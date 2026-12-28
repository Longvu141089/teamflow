// CCM Teamflow app shell: routing, layout and all screens.
import * as C from './core.js';
import { S, esc, byId, rows, tasks, projects, members, activeMembers, teams, today, addDays, toast, errMsg } from './core.js';
import * as U from './ui.js';
import { $, $$, modal, drawer, closeDrawer, confirmBox, options, fmtDate, fmtHours, relDue, avatar, person, flag, statusIcon, progress, effort, dueCell, commentIcon, projectTag, projectStatusTag, roleTag, teamTag, statusLabel, priorityLabel, projectStatusLabel, roleLabel, leaveLabel, STATUSES, PRIORITIES, PROJECT_STATUSES, STATUS_COLOR, PALETTE, fmtDay, bindTips } from './ui.js';
import { t, lang, setLang } from './i18n.js';
import { loadSampleData, removeSampleData } from './sample.js';

const root = document.getElementById('root');
const ui = JSON.parse(sessionStorage.getItem('tf_ui') || '{}'); // remembered filters
const remember = () => sessionStorage.setItem('tf_ui', JSON.stringify(ui));

// =================================================================== boot
if (!C.configured && !new URLSearchParams(location.search).has('emu')) {
  root.innerHTML = authShell(`<h2>${esc(t('Almost there'))}</h2><p>${esc(t('This copy of CCM Teamflow is not connected to Firebase yet. Open firebase-config.js and paste your Firebase web config (see the setup guide, step 3).'))}</p>`);
} else {
  root.innerHTML = `<div class="auth"><div class="muted">${esc(t('Loading...'))}</div></div>`;
  C.watchAuth(async (state, err) => {
    if (state === 'ready') { startApp(); return; }
    if (state === 'noaccess') { await renderLogin(t('This account is not active. Ask your Leader or Supervisor.')); return; }
    if (state === 'error') { await renderLogin(errMsg(err)); return; }
    await renderLogin();
  });
}

function authShell(inner) {
  return `<div class="auth"><div class="auth-card">
    <div class="brand">${brandLogo()}<span class="grow" style="flex:1"></span>${langSwitch()}</div>
    ${inner}</div></div>`;
}
// CCM Teamflow logo: two chevrons (amber, teal) and the name
function brandLogo() {
  return `<svg class="brand-ico" width="30" height="26" viewBox="0 0 34 30" aria-hidden="true"><path d="M2 3h11l9 12-9 12H2l9-12z" fill="#f4a523"/><path d="M14 3h9l9 12-9 12h-9l9-12z" fill="#3fb3c4"/></svg><span class="brand-text"><b>CCM</b> Teamflow</span>`;
}
function langSwitch() {
  return `<span class="seg" data-lang-seg><button type="button" data-lang="vi" class="${lang() === 'vi' ? 'on' : ''}">VI</button><button type="button" data-lang="en" class="${lang() === 'en' ? 'on' : ''}">EN</button></span>`;
}
function bindLang(el, rerender) {
  $$('[data-lang]', el).forEach((b) => b.addEventListener('click', () => { setLang(b.dataset.lang); rerender(); }));
}

async function renderLogin(message = '') {
  let setupDone = true;
  try { setupDone = await C.isSetupDone(); } catch (e) { message = message || errMsg(e); }
  if (!setupDone) return renderSetup();
  root.innerHTML = authShell(`
    <h2>${esc(t('Sign in'))}</h2>
    <form id="login">
      <label class="field">${esc(t('Login ID'))}<input type="text" name="username" autocomplete="username" autocapitalize="none" required></label>
      <label class="field">${esc(t('Password'))}<input type="password" name="password" autocomplete="current-password" required></label>
      <div class="err">${esc(message)}</div>
      <button class="btn primary" style="justify-content:center">${esc(t('Sign in'))}</button>
    </form>
    <p class="switch small">${esc(t('No account? Your Leader or Supervisor creates your login ID.'))}</p>`);
  bindLang(root, () => renderLogin(message));
  const f = $('#login');
  f.username.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('button.primary', f); b.disabled = true;
    $('.err', f).textContent = '';
    try { await C.login(f.username.value, f.password.value); } catch (er) { $('.err', f).textContent = errMsg(er); b.disabled = false; }
  });
}

function renderSetup() {
  root.innerHTML = authShell(`
    <h2>${esc(t('First-time setup'))}</h2>
    <p class="muted">${esc(t('No one has used this app yet. Create the Leader account. You can add Supervisors and Members after signing in.'))}</p>
    <form id="setup">
      <label class="field">${esc(t('Full name'))}<input type="text" name="name" required></label>
      <label class="field">${esc(t('Login ID'))}<input type="text" name="username" autocapitalize="none" required placeholder="leader"></label>
      <label class="field">${esc(t('Password'))}<input type="password" name="password" autocomplete="new-password" required minlength="6"></label>
      <div class="err"></div>
      <button class="btn primary" style="justify-content:center">${esc(t('Create Leader account'))}</button>
    </form>`);
  bindLang(root, renderSetup);
  const f = $('#setup');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('button.primary', f); b.disabled = true;
    try { await C.setupFirstLeader({ name: f.name.value, username: f.username.value, password: f.password.value }); }
    catch (er) { S.bootstrapping = false; $('.err', f).textContent = errMsg(er); b.disabled = false; }
  });
}

// =================================================================== shell
let started = false;
function startApp() {
  if (!started) {
    started = true;
    window.addEventListener('hashchange', render);
    C.onData(() => { if (!$('#modal') && !document.activeElement?.matches?.('input:not([type=checkbox]):not([type=radio]),textarea,select')) render(); else pendingRender = true; refreshDrawer(); });
    document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !$('#modal') && !document.activeElement?.matches?.('input:not([type=checkbox]):not([type=radio]),textarea,select')) { pendingRender = false; render(); } }, 50));
  }
  render();
}
let pendingRender = false;

const NAV = [
  ['dashboard', '📊', 'Dashboard'],
  ['home', '🏠', 'My work'],
  ['projects', '📁', 'Projects'],
  ['tasks', '✅', 'Tasks'],
  ['categories', '⚙️', 'Config'],
  ['workforce', '👥', 'Workforce'],
  ['time', '⏱️', 'Time'],
  ['reports', '📝', 'Weekly reports'],
  ['board', '🗒️', 'Whiteboard'],
];

function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  return { name: parts[0] || 'home', a: parts[1], b: parts[2] };
}

function render() {
  if (!S.me || S.dragging) return; // a sticky note is being dragged: redraw when it is dropped
  const r = route();
  const scrollY = window.scrollY;
  const pendingLeave = C.isManager() ? rows('timeoff').filter((x) => x.status === 'pending' && canReviewLeave(x)).length : 0;
  const unreadNotes = C.notifications().filter((n) => n.unread).length;
  const reqCount = C.taskRequests().filter((x) => x.approval === 'pending' && C.canManageTask(x)).length;
  root.innerHTML = `
  <div class="app">
    <aside class="sidebar" id="sidebar">
      <div class="brand">${brandLogo()}</div>
      <nav class="nav">
        ${NAV.filter(([k]) => k !== 'categories' || C.isManager()).map(([k, ico, label]) => `<a href="#/${k}" class="${r.name === k ? 'active' : ''}"><span class="ico">${ico}</span>${esc(t(label))}
          ${k === 'home' && unreadNotes ? `<span class="count" title="${esc(t('Notifications'))}">${unreadNotes}</span>` : ''}
          ${k === 'tasks' && reqCount ? `<span class="count" title="${esc(t('Task requests'))}">${reqCount}</span>` : ''}
          ${k === 'workforce' && pendingLeave ? `<span class="count" title="${esc(t('Pending requests'))}">${pendingLeave}</span>` : ''}</a>`).join('')}
      </nav>
      <div class="sidebar-foot">
        <div style="padding:0 6px 10px">${langSwitch()}</div>
        <button class="me-card" id="meBtn">${avatar(S.me)}<span style="min-width:0"><b class="nm" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(S.me.name)}</b><span class="small muted">${esc(roleLabel(S.me.role))}</span></span></button>
      </div>
    </aside>
    <div>
      <div class="mobile-bar"><button class="btn icon" id="menuBtn" aria-label="Menu">☰</button><b class="mobile-brand">${brandLogo()}</b></div>
      <main class="main" id="main"></main>
    </div>
  </div>`;
  bindLang(root, render);
  $('#meBtn').addEventListener('click', accountModal);
  $('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $$('.nav a').forEach((a) => a.addEventListener('click', () => $('#sidebar').classList.remove('open')));
  const main = $('#main');
  const views = { home: viewHome, projects: viewProjects, tasks: viewTasks, time: viewTime, workforce: viewWorkforce, reports: viewReports, board: viewBoard, categories: viewCategories, dashboard: viewDashboard };
  (views[r.name] || viewHome)(main, r);
  bindTips(main);
  window.scrollTo(0, scrollY);
}

// =================================================================== account
function accountModal() {
  const m = S.me;
  modal({
    title: t('My account'),
    body: `<div class="person" style="margin-bottom:14px">${avatar(m, 'lg')}<span><b>${esc(m.name)}</b><br><span class="muted small">${esc(t('Login ID'))}: ${esc(m.username)} · ${esc(roleLabel(m.role))}</span></span></div>
      <div class="form-grid">
        <label class="field full">${esc(t('Full name'))}<input type="text" name="name" value="${esc(m.name)}"></label>
        <label class="field full">${esc(t('Skills (comma separated)'))}<input type="text" name="skills" value="${esc(m.skills || '')}"></label>
      </div>
      <h3 style="margin-top:18px">${esc(t('Change password'))}</h3>
      <div class="form-grid">
        <label class="field full">${esc(t('Current password'))}<input type="password" name="current" autocomplete="current-password"></label>
        <label class="field">${esc(t('New password'))}<input type="password" name="next" autocomplete="new-password"></label>
        <label class="field">${esc(t('Repeat new password'))}<input type="password" name="next2" autocomplete="new-password"></label>
      </div>`,
    extraButtons: `<button type="button" class="btn danger" id="logoutBtn">${esc(t('Sign out'))}</button>${C.isLeader() ? `<button type="button" class="btn" id="dataBtn">${esc(t('Sample data'))}</button>` : ''}`,
    onOpen: (f) => {
      $('#logoutBtn', f).addEventListener('click', () => { U.closeModal(); C.logout(); });
      $('#dataBtn', f)?.addEventListener('click', sampleDataModal);
    },
    onSubmit: async (fd) => {
      if (fd.name.trim() && (fd.name.trim() !== m.name || fd.skills !== (m.skills || ''))) await C.save('members', m.id, { name: fd.name.trim(), skills: fd.skills });
      if (fd.next || fd.current) {
        if (fd.next !== fd.next2) throw new Error(t('The two new passwords do not match.'));
        await C.changePassword(fd.current, fd.next);
        toast(t('Password changed.'));
      } else toast(t('Saved.'));
    },
  });
}

function sampleDataModal() {
  const hasSample = rows('projects').some((p) => p.sample) || rows('members').some((m) => m.sample);
  modal({
    title: t('Sample data'),
    body: `<p>${esc(t('Load sample teams, people, projects, tasks, time logs, shifts and leave so you can try every screen. Sample people get login IDs with the password Demo@123.'))}</p>
      <p class="muted small">${esc(t('Removing sample data hides every sample item and switches off the sample logins. Your own data is not touched.'))}</p>
      <div class="err" id="sdProg"></div>`,
    submit: hasSample ? t('Remove sample data') : t('Load sample data'),
    onSubmit: async (fd, form) => {
      const prog = (s) => { $('#sdProg', form).textContent = s; };
      if (hasSample) await removeSampleData(prog); else await loadSampleData(prog);
      toast(t('Done.'));
    },
  });
}

// =================================================================== assignees (several people per task, hours per person)
const memberName = (id) => byId('members', id)?.name || '?';
const assigneeNames = (tk) => C.assigneeIds(tk).map(memberName).join(', ');
function avatarStack(tk, max = 3) {
  const ids = C.assigneeIds(tk);
  if (!ids.length) return avatar(null);
  return `<span class="av-stack" title="${esc(assigneeNames(tk))}">${ids.slice(0, max).map((id) => avatar(byId('members', id))).join('')}${ids.length > max ? `<span class="avatar more">+${ids.length - max}</span>` : ''}</span>`;
}
function assigneeCell(tk) {
  const ids = C.assigneeIds(tk);
  if (ids.length <= 1) return `${person(ids[0] || null, false)} <span class="small">${esc(byId('members', ids[0])?.name.split(' ').slice(-1)[0] || '')}</span>`;
  return avatarStack(tk, 4);
}
// tick list of people, each with the hours allocated to them. sel: [{id, hours}]
function assigneePicker(people, sel = [], defHours = 8) {
  const has = new Map(sel.map((x) => [x.id, x.hours]));
  const list = [...people];
  sel.forEach((x) => { if (!list.find((m) => m.id === x.id) && byId('members', x.id)) list.push(byId('members', x.id)); });
  return `<div class="ms" data-ms><button type="button" class="ms-btn"></button><div class="ms-pop" hidden>
    ${list.map((m) => `<div class="ms-row"><label><input type="checkbox" value="${esc(m.id)}" ${has.has(m.id) ? 'checked' : ''}> ${esc(m.name)}${m.role !== 'member' ? ` <span class="muted small">· ${esc(roleLabel(m.role))}</span>` : ''}</label>
      <input type="number" class="ms-h" min="0" step="0.5" value="${esc(has.has(m.id) ? has.get(m.id) : defHours)}" ${has.has(m.id) ? '' : 'disabled'} aria-label="${esc(t('Hours'))}"><span class="small muted">h</span></div>`).join('') || `<div class="muted small">${esc(t('No one to assign.'))}</div>`}
  </div></div>`;
}
// wires a picker inside el; returns a function that reads the ticked people [{id, hours}]
function bindPicker(el, onChange) {
  const box = $('[data-ms]', el);
  if (!box) return () => [];
  const btn = $('.ms-btn', box), pop = $('.ms-pop', box);
  const read = () => $$('.ms-row', box).filter((r) => $('input[type=checkbox]', r).checked)
    .map((r) => ({ id: $('input[type=checkbox]', r).value, hours: Math.max(0, Number($('.ms-h', r).value) || 0) }));
  const sum = () => {
    const v = read();
    btn.textContent = v.length ? v.map((x) => `${memberName(x.id)} (${x.hours}h)`).join(', ') : t('Unassigned');
    onChange?.(v);
  };
  btn.addEventListener('click', () => { pop.hidden = !pop.hidden; });
  $$('.ms-row', box).forEach((r) => {
    const cb = $('input[type=checkbox]', r), h = $('.ms-h', r);
    cb.addEventListener('change', () => { h.disabled = !cb.checked; sum(); });
    h.addEventListener('input', sum);
  });
  sum();
  return read;
}
// the estimated-hours box follows the sum of allocations while anyone is ticked
function syncEst(input, sel) {
  if (!input) return;
  if (sel.length) { input.value = sel.reduce((a, x) => a + x.hours, 0); input.disabled = true; } else input.disabled = false;
}
// fields to save when a manager changes who works on a task (keeps each person's progress)
function assigneeFields(tk, sel) {
  const ids = sel.map((x) => x.id);
  const parts = {}, full = {};
  sel.forEach((x) => {
    const old = tk ? C.partOf(tk, x.id) : null;
    full[x.id] = parts[x.id] = { hours: x.hours, status: old?.status || 'todo', progress: old?.progress || 0, completedAt: old?.completedAt || null };
  });
  if (tk && Array.isArray(tk.assigneeIds)) C.assigneeIds(tk).filter((id) => !ids.includes(id)).forEach((id) => { parts[id] = C.deleteField(); });
  const assignedAt = {}, assignedBy = {};
  ids.filter((id) => !(tk && C.isAssigned(tk, id))).forEach((id) => { assignedAt[id] = Date.now(); assignedBy[id] = S.me.id; });
  return { assigneeIds: ids, parts, assigneeId: null, assignedAt, assignedBy, ...(sel.length ? { estHours: sel.reduce((a, x) => a + x.hours, 0), ...C.rollUp(full) } : {}) };
}
// update one person's part; when it is your own part and it just became done, offer to log the time
async function setPart(tk, memberId, ch) {
  const before = C.partOf(tk, memberId);
  try { await C.updateTask(tk.id, (fresh) => C.partChanges(fresh, memberId, ch)); } catch (e) { toast(errMsg(e), true); return; }
  if (ch.status === 'done' && before && !C.partDone(before) && memberId === S.me.id && C.isApproved(tk)) doneLogModal(tk.id);
}
// move a task to a status from the board: your own part if you are on it, otherwise (manager) everyone's part
async function setTaskStatus(tk, status) {
  if (C.isAssigned(tk, S.me.id)) {
    await setPart(tk, S.me.id, statusChanges(C.partOf(tk, S.me.id), status));
    const after = byId('tasks', tk.id);
    if (after && after.status !== status && C.assigneeIds(after).length > 1) toast(t('Your part is updated. The task moves when everyone has reached that step.'));
    return;
  }
  // a manager moves everyone's part: parts already done keep their date; a finished task moved back reopens everyone
  const move = (f) => {
    const ids = C.assigneeIds(f);
    if (!Array.isArray(f.assigneeIds) || !ids.length) return statusChanges(f, status);
    const parts = {};
    ids.forEach((id) => {
      const pt = C.partOf(f, id);
      const keep = C.partDone(pt) && (status === 'done' || !C.isDone(f));
      parts[id] = { hours: pt.hours, status: pt.status, progress: pt.progress, completedAt: pt.completedAt, ...(keep ? {} : statusChanges(pt, status)) };
    });
    return { parts, ...C.rollUp(parts) };
  };
  try { await C.updateTask(tk.id, move); } catch (e) { toast(errMsg(e), true); }
}
function doneLogModal(taskId) {
  const tk = byId('tasks', taskId), part = tk && C.partOf(tk, S.me.id);
  if (!part) return;
  const logged = C.loggedHours(taskId, S.me.id);
  const left = Math.max(0, Math.round((part.hours - logged) * 4) / 4);
  logTimeModal({ taskId, hours: left || '', title: t('Done! Log your time'),
    intro: t('You finished your part. Allocated {a}h, already logged {l}h. Check the hours and save, or close if nothing is left to log.', { a: part.hours, l: logged }) });
}

// =================================================================== shared task list (phase/group list like a sheet)
const LIST_HEAD = () => `<div class="trow head"><div class="h-name">${esc(t('Name'))}<button class="sub-all" data-suball title="${esc(t('Show or hide the subtasks of every task'))}">${ui.subAll ? '⊟' : '⊞'} ${esc(ui.subAll ? t('Hide subtasks') : t('Show subtasks'))}</button></div><div>${esc(t('Priority'))}</div><div>${esc(t('Assignee'))}</div><div>${esc(t('Lead'))}</div><div>${esc(t('Start'))}</div><div>${esc(t('Due'))}</div><div>${esc(t('Days'))}</div><div>${esc(t('Progress'))}</div><div>${esc(t('Effort'))}</div><div>${esc(t('Latest comment'))}</div></div>`;
// the task's category as a small coloured tag (its definition shows on hover)
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#6b7280');
function catTag(tk, full = false) {
  const c = C.categoryOf(tk);
  return c && !c.del ? `<span class="cat-tag ${full ? 'full' : ''}" style="--cc:${safeColor(c.color)}" title="${esc(c.name + (c.description ? ': ' + c.description : ''))}">${esc(c.name)}</span>` : '';
}
const catOptions = (cur) => options(C.categories().map((c) => [c.id, c.name]), cur, { empty: t('No category') });
// "☑ 2/5" next to a task title when it has subtasks
function subChip(tk) {
  const sub = C.subtasksOf(tk);
  return sub.length ? `<span class="sub-chip ${sub.every((x) => x.done) ? 'all' : ''}" title="${esc(t('Subtasks'))}">☑ ${sub.filter((x) => x.done).length}/${sub.length}</span>` : '';
}
function taskRow(tk, { showProject = false } = {}) {
  const dur = tk.startDate && tk.dueDate ? C.diffDays(tk.startDate, tk.dueDate) : '';
  const lead = byId('members', tk.leadId);
  const cs = C.comments(tk.id);
  const last = cs[cs.length - 1];
  const p = byId('projects', tk.projectId);
  const subs = C.isApproved(tk) ? C.subtasksOf(tk) : [];
  const open = subs.length && subOpen(tk.id);
  return `<div class="trow task ${subs.length ? 'has-sub' : ''} ${open ? 'sub-open' : ''}" data-task="${esc(tk.id)}">
    <div class="tname c-name">${subs.length ? `<span class="sub-caret" aria-hidden="true">▶</span>` : '<span class="sub-caret none"></span>'}${statusIcon(tk.status)}<span class="t">${esc(tk.title)}</span>${catTag(tk)}${subChip(tk)}${subs.length ? `<button class="open-task" data-opentask="${esc(tk.id)}" title="${esc(t('Open task details'))}" aria-label="${esc(t('Open task details'))}">↗</button>` : ''}${C.isOverdue(tk) ? `<span class="warn-ico" title="${esc(t('Overdue'))}">⚠</span>` : ''}${showProject && p ? `<span class="proj">· ${esc(p.name)}</span>` : ''}</div>
    <div class="c-pri">${flag(tk.priority)}</div>
    <div class="c-ass">${assigneeCell(tk)}</div>
    <div class="c-lead">${lead ? avatar(lead) : avatar(null)}</div>
    <div class="c-start">${esc(fmtDate(tk.startDate))}</div>
    <div class="c-due">${dueCell(tk)}</div>
    <div class="c-dur">${dur}</div>
    <div class="c-prog">${progress(C.isDone(tk) ? 100 : tk.progress)}</div>
    <div class="c-eff">${effort(tk.effort, C.canManageTask(tk) && !C.isAssigned(tk, C.S.me.id), tk.id)}</div>
    <div class="c-cmt"><span class="cmt">${commentIcon}${cs.length ? `<b>${cs.length}</b><span class="txt">${esc(last.body)}</span>` : ''}</span></div>
  </div>${open ? subBranch(tk, subs) : ''}`;
}
// a task's subtasks drawn as branches under its row (open one task by clicking it, or all with the header button)
const subOpen = (id) => (ui.subOpenMap?.[id] ?? !!ui.subAll);
function subBranch(tk, subs) {
  const edit = C.canEditSubtasks(tk), td = today();
  return `<div class="sub-branch" data-branch="${esc(tk.id)}">${subs.map((x, i) => `<div class="trow sub ${x.done ? 'done' : ''} ${i === subs.length - 1 ? 'last' : ''}" data-subof="${esc(tk.id)}">
      <div class="tname c-name"><span class="tree"></span><input type="checkbox" data-subtick="${esc(x.id)}" ${x.done ? 'checked' : ''} ${edit ? '' : 'disabled'} aria-label="${esc(t('Done'))}"><span class="t">${esc(x.title)}</span></div>
      <div class="c-pri"></div>
      <div class="c-ass">${x.assigneeId ? person(x.assigneeId) : `<span class="muted small">${esc(t('No one'))}</span>`}</div>
      <div class="c-lead"></div><div class="c-start"></div>
      <div class="c-due">${x.due ? `<span class="${!x.done && x.due < td ? 'red' : ''}">${esc(fmtDate(x.due))}</span>` : ''}</div>
      <div class="c-dur"></div>
      <div class="c-prog small ${x.done ? 'green' : 'muted'}" ${x.done && x.doneAt ? `title="${esc(fmtDate(x.doneAt))}"` : ''}>${x.done ? `✓ ${esc(t('Done'))}` : esc(t('Not done'))}</div>
      <div class="c-eff"></div><div class="c-cmt">${edit ? `<button class="sub-del" data-subkill="${esc(x.id)}" title="${esc(t('Delete subtask'))}" aria-label="${esc(t('Delete subtask'))}">🗑 ${esc(t('Delete'))}</button>` : ''}</div></div>`).join('')}</div>`;
}
function bindTaskRows(el) {
  $$('[data-task]', el).forEach((r) => r.addEventListener('click', (e) => {
    if (e.target.closest('[data-effort]')) return;
    const id = r.dataset.task;
    // a task with subtasks opens or closes its branches; "Details" opens the task itself
    if (r.classList.contains('has-sub') && !e.target.closest('[data-opentask]')) {
      ui.subOpenMap = { ...(ui.subOpenMap || {}), [id]: !subOpen(id) }; remember(); render(); return;
    }
    openTask(id);
  }));
  $$('[data-suball]', el).forEach((b) => b.addEventListener('click', () => { ui.subAll = !ui.subAll; ui.subOpenMap = {}; remember(); render(); }));
  $$('[data-subof]', el).forEach((r) => r.addEventListener('click', (e) => { if (!e.target.closest('input,button')) openTask(r.dataset.subof); }));
  $$('[data-subkill]', el).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const tid = b.closest('[data-subof]').dataset.subof, sid = b.dataset.subkill;
    const x = C.subtasksOf(byId('tasks', tid)).find((y) => y.id === sid);
    confirmBox(t('Delete the subtask "{title}"?', { title: x?.title || '' }), async () => {
      try { await C.save('tasks', tid, { subtasks: { [sid]: C.deleteField() } }); toast(t('Subtask deleted.')); } catch (er) { toast(errMsg(er), true); }
    });
  }));
  $$('[data-subtick]', el).forEach((c) => c.addEventListener('change', async () => {
    const tid = c.closest('[data-subof]').dataset.subof;
    try { await C.updateSubtask(tid, c.dataset.subtick, { done: c.checked, doneAt: c.checked ? today() : null }); } catch (er) { c.checked = !c.checked; toast(errMsg(er), true); render(); }
  }));
  $$('[data-effort] span', el).forEach((s) => s.addEventListener('click', async (e) => {
    e.stopPropagation();
    const id = s.parentElement.dataset.effort;
    const tk = byId('tasks', id);
    const v = Number(s.dataset.v);
    try { await C.save('tasks', id, { effort: tk.effort === v ? 0 : v }); } catch (er) { toast(errMsg(er), true); }
  }));
  $$('[data-collapse]', el).forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.collapse;
    ui.collapsed = ui.collapsed || {};
    ui.collapsed[key] = !ui.collapsed[key]; remember(); render();
  }));
}
// groups: [{key, label, color, items, addPhase?}]
function groupedList(groups, opts = {}) {
  let h = `<div class="tlist">${LIST_HEAD()}`;
  groups.forEach((g) => {
    const collapsed = ui.collapsed?.[g.key];
    h += `<div class="group-head ${collapsed ? 'collapsed' : ''}"><button class="caret" data-collapse="${esc(g.key)}" aria-label="toggle">▼</button>
      <span class="tag solid" style="background:${esc(g.color || '#6b7280')}">${esc(g.label)}</span><span class="n">${g.items.length}</span>${g.extra || ''}</div>`;
    if (!collapsed) {
      h += g.items.map((x) => taskRow(x, opts)).join('');
      if (!g.items.length) h += `<div class="add-row muted small">${esc(t('No tasks'))}</div>`;
      if (g.addTask) h += `<div class="add-row"><button data-addtask="${esc(g.addTask)}">+ ${esc(t('Add task'))}</button></div>`;
    }
  });
  if (!groups.length) h += `<div class="empty">${esc(t('Nothing here yet.'))}</div>`;
  return h + '</div>';
}
const sortTasks = (a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority);

// =================================================================== task drawer
function openTask(id) {
  S.openTask = id;
  refreshDrawer(true);
}
function refreshDrawer(force) {
  if (!S.openTask) return;
  if (!force && !$('#drawer')) return;
  if (!force && document.activeElement && $('#drawer')?.contains(document.activeElement) && document.activeElement.matches('input,textarea,select')) {
    // someone is typing in the drawer: leave the form alone, but keep the subtask list current
    if (document.activeElement.closest('.subtasks')) redrawSubtasks($('#drawer .drawer'), S.openTask);
    return;
  }
  const tk = byId('tasks', S.openTask);
  if (!tk || tk.del) { closeDrawer(); return; }
  const p = byId('projects', tk.projectId);
  const mgr = C.canManageTask(tk);
  const ids = C.assigneeIds(tk);
  const myPart = C.partOf(tk, S.me.id);
  // the Status/Progress boxes at the top: your own part, or the task itself when nobody is on it
  const mode = myPart && C.canUpdatePart(tk, S.me.id) ? 'mine' : !ids.length && mgr ? 'task' : 'view';
  const cur = mode === 'mine' ? myPart : tk;
  const canStatus = mode !== 'view';
  const phases = p?.phases || [];
  const logs = rows('timelogs').filter((l) => l.taskId === tk.id).sort((a, b) => b.date.localeCompare(a.date));
  const logged = logs.reduce((s, l) => s + Number(l.hours || 0), 0);
  const cs = C.comments(tk.id);
  const canLog = C.isApproved(tk) && (C.isAssigned(tk, S.me.id) || mgr);
  const scroll = $('#drawer .drawer-body')?.scrollTop || 0;
  const people = C.assignable(tk.teamId);
  const partRows = C.partsOf(tk).map((pt) => {
    const edit = mgr || (pt.id === S.me.id && C.canUpdatePart(tk, pt.id));
    const od = C.partOverdue(tk, pt), late = C.partLate(tk, pt);
    return `<tr><td>${person(pt.id)}</td><td class="nowrap">${fmtHours(pt.hours)}</td><td class="nowrap muted">${fmtHours(C.loggedHours(tk.id, pt.id))}</td>
      <td>${edit && C.isApproved(tk) ? `<select data-pst="${esc(pt.id)}" style="min-height:30px;padding:2px 6px">${options(STATUSES.map((x) => [x, statusLabel(x)]), pt.status)}</select>` : `${statusIcon(pt.status)} ${esc(statusLabel(pt.status))}`}</td>
      <td style="min-width:90px">${progress(C.partDone(pt) ? 100 : pt.progress)}</td>
      <td class="small nowrap ${od || late ? 'red' : ''}">${C.partDone(pt) ? esc(fmtDate(pt.completedAt)) : od ? '⚠ ' + esc(t('Overdue')) : ''}</td></tr>`;
  }).join('');
  const html = `
    <div class="drawer-head">${statusIcon(tk.status)}<h2>${esc(tk.title)}</h2><button class="btn ghost icon" data-close aria-label="${esc(t('Close'))}">✕</button></div>
    <div class="drawer-body">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${projectTag(p)} ${catTag(tk, true)} ${phases.find((x) => x.id === tk.phaseId) ? `<span class="tag" style="background:#f0f2f5">${esc(phases.find((x) => x.id === tk.phaseId).name)}</span>` : ''} ${C.isOverdue(tk) ? `<span class="tag st-at_risk">⚠ ${esc(relDue(tk.dueDate))}</span>` : ''} ${C.finishedLate(tk) ? `<span class="tag st-on_hold">${esc(t('Finished late'))}</span>` : ''}</div>
      ${!C.isApproved(tk) ? `<div class="card" style="background:${tk.approval === 'rejected' ? '#fdecec' : '#fff8e6'};box-shadow:none;padding:12px">
        <b>${esc(tk.approval === 'rejected' ? t('Rejected') : t('Waiting for approval'))}</b> · <span class="small">${esc(t('Proposed by {name}', { name: byId('members', tk.createdBy)?.name || '?' }))}</span>${tk.rejectReason ? `<div class="small">${esc(tk.rejectReason)}</div>` : ''}
        ${tk.approval === 'pending' && mgr ? `<div style="margin-top:8px;display:flex;gap:8px"><button class="btn sm primary" data-approve="${esc(tk.id)}">✓ ${esc(t('Approve'))}</button><button class="btn sm danger" data-reject="${esc(tk.id)}">✕ ${esc(t('Reject'))}</button><span class="small muted" style="align-self:center">${esc(t('Edits below are saved when you approve.'))}</span></div>` : ''}
        ${tk.createdBy === S.me.id && !mgr ? `<div style="margin-top:8px"><button class="btn sm" data-withdraw="${esc(tk.id)}">${esc(tk.approval === 'pending' ? t('Withdraw') : t('Dismiss'))}</button></div>` : ''}
      </div>` : ''}
      <div class="form-grid">
        <label class="field">${esc(mode === 'mine' && ids.length > 1 ? t('My status') : t('Status'))}<select id="dStatus" ${canStatus ? '' : 'disabled'}>${options(STATUSES.map((s) => [s, statusLabel(s)]), cur.status)}</select></label>
        <label class="field"><span>${esc(mode === 'mine' && ids.length > 1 ? t('My progress') : t('Progress'))}: <b id="dProgV">${cur.status === 'done' ? 100 : cur.progress || 0}</b>%</span><input type="range" id="dProg" min="0" max="100" step="5" value="${cur.status === 'done' ? 100 : cur.progress || 0}" ${canStatus ? '' : 'disabled'}></label>
        ${ids.length ? `<div class="field full">${esc(t('Assignees'))} <span class="muted small">· ${esc(t('Task overall'))}: ${esc(statusLabel(tk.status))}, ${C.isDone(tk) ? 100 : tk.progress || 0}%</span>
          <div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Person'))}</th><th>${esc(t('Allocated'))}</th><th>${esc(t('Logged'))}</th><th>${esc(t('Status'))}</th><th>${esc(t('Progress'))}</th><th></th></tr></thead><tbody>${partRows}</tbody></table></div></div>` : ''}
        ${mgr ? `
        <label class="field full">${esc(t('Title'))}<input type="text" id="dTitle" value="${esc(tk.title)}"></label>
        <div class="field full">${esc(t('Assignees and hours'))}<div id="dAss">${assigneePicker(people, C.partsOf(tk).map((x) => ({ id: x.id, hours: x.hours })), 8)}</div></div>
        <label class="field">${esc(t('Lead'))}<select id="dLead">${options(activeMembers().map((m) => [m.id, m.name]), tk.leadId, { empty: '-' })}</select></label>
        <label class="field">${esc(t('Category'))}<select id="dCat">${catOptions(tk.categoryId)}</select></label>
        <label class="field">${esc(t('Priority'))}<select id="dPri">${options(PRIORITIES.map((x) => [x, priorityLabel(x)]), tk.priority)}</select></label>
        <label class="field">${esc(t('Phase'))}<select id="dPhase">${options(phases.map((x) => [x.id, x.name]), tk.phaseId, { empty: '-' })}</select></label>
        <label class="field">${esc(t('Start date'))}<input type="date" id="dStart" value="${esc(tk.startDate || '')}"></label>
        <label class="field">${esc(t('Due date'))}<input type="date" id="dDue" value="${esc(tk.dueDate || '')}"></label>
        <label class="field">${esc(t('Estimated hours'))}<input type="number" id="dEst" min="0" step="0.5" value="${esc(tk.estHours || 0)}"></label>
        <label class="field">${esc(t('Effort rating'))}<span style="padding-top:6px">${effort(tk.effort, true, tk.id)}</span></label>
        <label class="field full">${esc(t('Description'))}<textarea id="dDesc" class="desc-area">${esc(tk.description || '')}</textarea></label>
        ` : `
        ${ids.length ? '' : `<div class="field">${esc(t('Assignee'))}<div>${person(null)}</div></div>`}
        <div class="field">${esc(t('Lead'))}<div>${person(tk.leadId)}</div></div>
        <div class="field">${esc(t('Priority'))}<div>${flag(tk.priority)}</div></div>
        <div class="field">${esc(t('Dates'))}<div>${esc(fmtDate(tk.startDate))} → ${dueCell(tk)}</div></div>
        <div class="field">${esc(t('Estimated hours'))}<div>${fmtHours(tk.estHours)}</div></div>
        <div class="field">${esc(t('Effort rating'))}<div>${effort(tk.effort)}</div></div>
        <div class="field full">${esc(t('Description'))}<div class="notes-box desc-box">${esc(tk.description || '-')}</div></div>`}
      </div>
      ${mgr ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="dSave">${esc(t('Save changes'))}</button><button class="btn" id="dMove" title="${esc(t('Move this task to another project'))}">⇄ ${esc(t('Move to project'))}</button><span style="flex:1"></span><button class="btn danger" id="dDel">${esc(t('Delete task'))}</button></div>` : ''}
      ${subtaskSection(tk)}
      <div>
        <div class="card-head"><h3 style="margin:0">${esc(t('Time'))}</h3><span class="muted small">${fmtHours(logged)} / ${fmtHours(tk.estHours)} ${esc(t('estimated'))}</span><span class="grow"></span>${canLog ? `<button class="btn sm" id="dLog">+ ${esc(t('Log time'))}</button>` : ''}</div>
        ${logs.length ? `<table class="tbl"><tbody>${logs.slice(0, 8).map((l) => `<tr><td class="nowrap">${esc(fmtDate(l.date))}</td><td>${person(l.memberId)}</td><td>${fmtHours(l.hours)}</td><td class="muted small">${esc(l.note || '')}</td><td class="right">${C.canEditLog(l) ? `<button class="btn ghost sm" data-logedit="${esc(l.id)}" title="${esc(t('Edit time entry'))}">✎</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<div class="muted small">${esc(t('No time logged yet.'))}</div>`}
      </div>
      <div>
        <h3>${esc(t('Comments'))} (${cs.length})</h3>
        ${cs.map((c) => `<div class="comment">${avatar(byId('members', c.authorId))}<div class="b"><div class="who"><b>${esc(byId('members', c.authorId)?.name || '?')}</b> · ${esc(new Date(c.createdAt || Date.now()).toLocaleString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }))}
          ${c.authorId === S.me.id || C.isLeader() ? ` · <a href="javascript:void 0" data-delc="${esc(c.id)}">${esc(t('Delete'))}</a>` : ''}</div><div style="white-space:pre-wrap">${esc(c.body)}</div></div></div>`).join('') || `<div class="muted small">${esc(t('No comments yet.'))}</div>`}
        ${mgr ? `<div style="display:flex;gap:8px;margin-top:8px"><textarea id="dCmt" placeholder="${esc(t('Write a comment for the team member...'))}" style="min-height:44px"></textarea><button class="btn primary" id="dCmtBtn">${esc(t('Send'))}</button></div>`
    : `<div class="muted small" style="margin-top:6px">${esc(t('Leaders and Supervisors leave comments here.'))}</div>`}
      </div>
    </div>`;
  const dr = $('#drawer') ? $('#drawer .drawer') : drawer('');
  dr.innerHTML = html;
  $$('[data-close]', dr).forEach((b) => b.addEventListener('click', closeDrawer));
  $('.drawer-body', dr).scrollTop = scroll;
  const setStatus = async (changes) => { try { await C.save('tasks', tk.id, changes); } catch (e) { toast(errMsg(e), true); } };
  const apply = (ch) => (mode === 'mine' ? setPart(tk, S.me.id, ch) : setStatus(ch));
  $('#dStatus', dr).addEventListener('change', (e) => apply(statusChanges(cur, e.target.value)));
  $$('[data-pst]', dr).forEach((sel) => sel.addEventListener('change', () => setPart(tk, sel.dataset.pst, statusChanges(C.partOf(tk, sel.dataset.pst), sel.value))));
  $('#dProg', dr).addEventListener('input', (e) => { $('#dProgV', dr).textContent = e.target.value; });
  $('#dProg', dr).addEventListener('change', (e) => {
    const v = Number(e.target.value);
    const ch = { progress: v };
    if (v === 100 && cur.status !== 'done') Object.assign(ch, statusChanges(cur, 'done'));
    else if (v > 0 && cur.status === 'todo') ch.status = 'in_progress';
    else if (v < 100 && cur.status === 'done') Object.assign(ch, statusChanges(cur, 'in_progress'), { progress: v });
    apply(ch);
  });
  $$('[data-effort] span', dr).forEach((s) => s.addEventListener('click', () => { const v = Number(s.dataset.v); setStatus({ effort: tk.effort === v ? 0 : v }); }));
  const readAss = mgr ? bindPicker($('#dAss', dr), (sel) => syncEst($('#dEst', dr), sel)) : () => [];
  const fields = (fresh = tk) => {
    const ch = {
      title: $('#dTitle', dr).value.trim() || tk.title, leadId: $('#dLead', dr).value || null,
      priority: $('#dPri', dr).value, categoryId: $('#dCat', dr).value || null, phaseId: $('#dPhase', dr).value || null, startDate: $('#dStart', dr).value || null,
      dueDate: $('#dDue', dr).value || null, estHours: Number($('#dEst', dr).value) || 0, description: $('#dDesc', dr).value,
    };
    if (ch.startDate && ch.dueDate && ch.dueDate < ch.startDate) { toast(t('Due date cannot be before start date.'), true); return null; }
    const sel = readAss();
    if (sel.length || C.assigneeIds(fresh).length) Object.assign(ch, assigneeFields(fresh, sel));
    return ch;
  };
  $('#dSave', dr)?.addEventListener('click', async () => {
    if (!fields()) return; // shows what is wrong
    try { await C.updateTask(tk.id, (fresh) => fields(fresh)); toast(t('Saved.')); } catch (e) { toast(errMsg(e), true); }
  });
  $('#dDel', dr)?.addEventListener('click', () => confirmBox(t('Delete this task?'), async () => { await C.remove('tasks', tk.id); closeDrawer(); }));
  $('#dLog', dr)?.addEventListener('click', () => logTimeModal({ taskId: tk.id }));
  $('#dMove', dr)?.addEventListener('click', () => moveTaskModal(tk));
  bindSubtasks(dr, tk);
  bindRequests(dr, mgr ? fields : null);
  $$('[data-withdraw]', dr).forEach((b) => b.addEventListener('click', closeDrawer));
  $('#dCmtBtn', dr)?.addEventListener('click', async () => {
    const body = $('#dCmt', dr).value.trim();
    if (!body) return;
    try {
      await C.save('comments', null, { taskId: tk.id, teamId: tk.teamId || null, authorId: S.me.id, body, createdAt: C.serverTimestamp() });
      $('#dCmt', dr).value = '';
    } catch (e) { toast(errMsg(e), true); }
  });
  $$('[data-delc]', dr).forEach((a) => a.addEventListener('click', () => C.remove('comments', a.dataset.delc).catch((e) => toast(errMsg(e), true))));
}
// ---------- subtasks: small checklist items inside a task (hours stay on the task itself)
function subtaskSection(tk) {
  if (!C.isApproved(tk)) return '';
  const list = C.subtasksOf(tk), edit = C.canEditSubtasks(tk);
  if (!list.length && !edit) return '';
  const td = today(), done = list.filter((x) => x.done).length;
  const ids = C.assigneeIds(tk);
  return `<div class="subtasks">
    <div class="card-head"><h3 style="margin:0">${esc(t('Subtasks'))}</h3>${list.length ? `<span class="muted small">${done}/${list.length} ${esc(t('done'))}</span>` : ''}</div>
    ${list.length ? `<div style="margin-bottom:8px">${progress(Math.round(done / list.length * 100))}</div>` : ''}
    ${list.map((x) => `<div class="sub-row ${x.done ? 'done' : ''}">
      <input type="checkbox" data-subdone="${esc(x.id)}" ${x.done ? 'checked' : ''} ${edit ? '' : 'disabled'} aria-label="${esc(t('Done'))}">
      <span class="sub-t ${edit ? 'link' : ''}" ${edit ? `data-subedit="${esc(x.id)}"` : ''}>${esc(x.title)}</span>
      ${x.assigneeId ? avatar(byId('members', x.assigneeId)) : ''}
      ${x.due ? `<span class="small nowrap ${!x.done && x.due < td ? 'red' : 'muted'}">${esc(fmtDate(x.due, true))}</span>` : ''}
      ${edit ? `<button class="sub-del" data-subdel="${esc(x.id)}" title="${esc(t('Delete subtask'))}" aria-label="${esc(t('Delete subtask'))}">🗑</button>` : ''}</div>`).join('')}
    ${edit ? `<div class="sub-add"><input type="text" id="subTitle" maxlength="200" placeholder="${esc(t('Add a subtask...'))}">
      <select id="subWho" title="${esc(t('Assignee'))}">${options(ids.map((id) => [id, memberName(id)]), '', { empty: t('No one') })}</select>
      <input type="date" id="subDue" title="${esc(t('Due date'))}" value="${esc(tk.dueDate || '')}">
      <button class="btn sm primary" id="subAdd">+ ${esc(t('Add'))}</button></div>` : ''}
  </div>`;
}
// redraw only the subtask list (the rest of the drawer may hold unsaved edits); keeps what is typed in the add row
function redrawSubtasks(dr, taskId) {
  const box = dr && $('.subtasks', dr), fresh = byId('tasks', taskId);
  if (!box || !fresh) return;
  const keep = ['subTitle', 'subWho', 'subDue'].map((id) => [id, $('#' + id, dr)?.value]);
  const focus = document.activeElement?.id;
  box.outerHTML = subtaskSection(fresh);
  keep.forEach(([id, v]) => { const el = $('#' + id, dr); if (el && v != null) el.value = v; });
  bindSubtasks(dr, fresh);
  if (focus && $('#' + focus, dr)) $('#' + focus, dr).focus();
}
function bindSubtasks(dr, tk) {
  const put = async (ch) => { try { await C.save('tasks', tk.id, { subtasks: ch }); redrawSubtasks(dr, tk.id); } catch (e) { toast(errMsg(e), true); } };
  const add = () => {
    const title = $('#subTitle', dr).value.trim();
    if (!title) { $('#subTitle', dr).focus(); return; }
    if (C.subtasksOf(tk).length >= 50) { toast(t('A task can have at most 50 subtasks.'), true); return; }
    $('#subTitle', dr).value = '';
    $('#subTitle', dr).focus(); // ready for the next one
    put({ [C.newId('tasks')]: { title, assigneeId: $('#subWho', dr).value || null, due: $('#subDue', dr).value || null, done: false, doneAt: null, order: Date.now() } });
  };
  $('#subAdd', dr)?.addEventListener('click', add);
  $('#subTitle', dr)?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  const putOne = async (sid, ch) => { try { await C.updateSubtask(tk.id, sid, ch); redrawSubtasks(dr, tk.id); } catch (e) { toast(errMsg(e), true); redrawSubtasks(dr, tk.id); } };
  $$('[data-subdone]', dr).forEach((c) => c.addEventListener('change', () => putOne(c.dataset.subdone, { done: c.checked, doneAt: c.checked ? today() : null })));
  $$('[data-subdel]', dr).forEach((b) => b.addEventListener('click', () => {
    const x = C.subtasksOf(byId('tasks', tk.id)).find((y) => y.id === b.dataset.subdel);
    confirmBox(t('Delete the subtask "{title}"?', { title: x?.title || '' }), () => put({ [b.dataset.subdel]: C.deleteField() }));
  }));
  $$('[data-subedit]', dr).forEach((el) => el.addEventListener('click', () => {
    const x = C.subtasksOf(tk).find((y) => y.id === el.dataset.subedit);
    if (!x) return;
    modal({
      title: t('Edit subtask'),
      body: `<div class="form-grid"><label class="field full">${esc(t('Title'))}<input type="text" name="title" maxlength="200" value="${esc(x.title)}"></label>
        <label class="field">${esc(t('Assignee'))}<select name="who">${options([...new Set([...C.assigneeIds(tk), ...(x.assigneeId ? [x.assigneeId] : [])])].map((id) => [id, memberName(id)]), x.assigneeId, { empty: t('No one') })}</select></label>
        <label class="field">${esc(t('Due date'))}<input type="date" name="due" value="${esc(x.due || '')}"></label></div>`,
      onSubmit: async (fd) => {
        if (!(fd.title || '').trim()) throw new Error(t('Write a title.'));
        await C.updateSubtask(tk.id, x.id, { title: fd.title.trim(), assigneeId: fd.who || null, due: fd.due || null });
        redrawSubtasks(dr, tk.id);
      },
    });
  }));
}
// ---------- move a task to another project the person manages
function moveTaskModal(tk) {
  const from = byId('projects', tk.projectId);
  // drafts are left out: their tasks are hidden from the people on them until the draft is published
  const targets = rows('projects').filter((p) => p.id !== tk.projectId && !p.draft && C.canManageProject(p))
    .sort((a, b) => (a.status === 'completed') - (b.status === 'completed') || a.name.localeCompare(b.name));
  if (!targets.length) { toast(t('There is no other project you can move this task to.'), true); return; }
  const phaseSel = (pid) => options((byId('projects', pid)?.phases || []).map((x) => [x.id, x.name]), '', { empty: '-' });
  const label = (p) => `${p.name}${p.status === 'completed' ? ` (${t('Completed')})` : ''}`;
  modal({
    title: t('Move task'),
    body: `<p class="small muted" style="margin-top:0">${esc(t('"{task}" leaves {from}. Its assignees, subtasks, comments and logged time go with it.', { task: tk.title, from: from?.name || '-' }))}</p>
      <div class="form-grid"><label class="field full">${esc(t('Move to project'))}<select name="pid">${options(targets.map((p) => [p.id, label(p)]), targets[0].id)}</select></label>
      <label class="field full">${esc(t('Phase'))}<select name="phase" id="mvPhase">${phaseSel(targets[0].id)}</select></label></div>`,
    submit: t('Move'),
    onOpen: (f) => $('[name=pid]', f).addEventListener('change', (e) => { $('#mvPhase', f).innerHTML = phaseSel(e.target.value); }),
    onSubmit: async (fd) => {
      const to = byId('projects', fd.pid);
      await C.moveTask(tk.id, to, fd.phase || null);
      toast(t('Task moved to {name}.', { name: to.name }));
    },
  });
}
// tk may be a task or one person's part (both carry status/progress)
function statusChanges(tk, status) {
  const ch = { status };
  if (status === 'done') { ch.completedAt = today(); ch.progress = 100; }
  else { ch.completedAt = null; if (tk.status === 'done' && (tk.progress || 0) >= 100) ch.progress = 90; }
  if (status === 'in_progress' && !(tk.progress > 0)) ch.progress = 10;
  return ch;
}

// =================================================================== task create modal
function newTaskModal({ projectId, phaseId, status } = {}) {
  // Leaders/Supervisors create tasks directly; anyone else proposes one for approval (assigned to themselves)
  const managed = [...projects(), ...C.draftProjects()].filter((p) => C.canManageProject(p));
  const propose = !managed.length;
  const myProjects = propose ? projects().filter(C.canProposeTask) : managed;
  if (!myProjects.length) { toast(propose ? t('You can only propose tasks in projects of your own team.') : t('Create a project first.'), true); return; }
  const p0 = myProjects.find((p) => p.id === projectId) || myProjects[0];
  let readAss = () => [];
  modal({
    title: propose ? t('Propose a task') : t('New task'),
    body: `${propose ? `<p class="small muted" style="margin-top:0">${esc(t('The task is assigned to you. It appears in lists after a Leader or Supervisor of your team approves it.'))}</p>` : ''}<div class="form-grid">
      ${C.templates().length ? `<label class="field full tpl-pick">📋 ${esc(t('Start from a task template'))}<select id="ntTpl">${options(C.templates().map((x) => [x.id, `${x.name}${C.categoryOf(x) ? ' · ' + C.categoryOf(x).name : ''} · ${fmtHours(x.estHours)}`]), '', { empty: t('No template (write the task yourself)') })}</select></label>` : ''}
      <label class="field full">${esc(t('Title'))}<input type="text" name="title" required></label>
      <label class="field">${esc(t('Project'))}<select name="projectId" id="ntProj">${options(myProjects.map((p) => [p.id, p.name]), p0.id)}</select></label>
      <label class="field">${esc(t('Phase'))}<select name="phaseId" id="ntPhase"></select></label>
      ${propose ? '' : `<div class="field full">${esc(t('Assignees and hours'))}<div id="ntAss"></div></div>
      <label class="field">${esc(t('Lead'))}<select name="leadId">${options(activeMembers().map((m) => [m.id, m.name]), S.me.id, { empty: '-' })}</select></label>`}
      <label class="field">${esc(t('Priority'))}<select name="priority">${options(PRIORITIES.map((x) => [x, priorityLabel(x)]), 'normal')}</select></label>
      <label class="field">${esc(t('Category'))}<select name="categoryId" id="ntCat">${catOptions('')}</select><span class="small muted" id="ntCatDef"></span></label>
      <label class="field">${esc(t('Estimated hours'))}<input type="number" name="estHours" id="ntEst" min="0" step="0.5" value="8"></label>
      <label class="field">${esc(t('Start date'))}<input type="date" name="startDate" value="${today()}"></label>
      <label class="field">${esc(t('Due date'))}<input type="date" name="dueDate" value="${addDays(today(), 7)}"></label>
      <label class="field full">${esc(t('Description'))}<textarea name="description" class="desc-area"></textarea></label>
    </div>`,
    submit: propose ? t('Send for approval') : t('Create task'),
    onOpen: (f) => {
      const fill = () => {
        const p = byId('projects', $('#ntProj', f).value);
        $('#ntPhase', f).innerHTML = options((p?.phases || []).map((x) => [x.id, x.name]), phaseId || p?.phases?.[0]?.id, { empty: '-' });
        const box = $('#ntAss', f);
        if (box) { box.innerHTML = assigneePicker(C.assignable(p?.teamId), [], 8); readAss = bindPicker(box, (sel) => syncEst($('#ntEst', f), sel)); }
      };
      $('#ntProj', f).addEventListener('change', fill); fill();
      const def = () => { const c = byId('categories', $('#ntCat', f).value); $('#ntCatDef', f).textContent = c?.description || ''; };
      $('#ntCat', f).addEventListener('change', def);
      // a template fills the title, category, estimated hours and description; everything stays editable
      $('#ntTpl', f)?.addEventListener('change', (e) => {
        const x = byId('templates', e.target.value);
        if (!x) return;
        $('[name=title]', f).value = x.name;
        if (x.categoryId && byId('categories', x.categoryId) && !byId('categories', x.categoryId).del) $('#ntCat', f).value = x.categoryId;
        def();
        if (x.description && !$('[name=description]', f).value.trim()) $('[name=description]', f).value = x.description;
        const est = $('#ntEst', f); est.value = Number(x.estHours) || 0;
        // with assignees picked, share the template hours between them
        const rowsH = $$('#ntAss .ms-row', f).filter((r) => $('input[type=checkbox]', r).checked).map((r) => $('.ms-h', r));
        if (rowsH.length) {
          const each = Math.round((Number(x.estHours) || 0) / rowsH.length * 2) / 2;
          rowsH.forEach((i) => { i.value = each; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
        }
      });
    },
    onSubmit: async (fd) => {
      if (!fd.title.trim()) throw new Error(t('Title is required.'));
      if (fd.startDate && fd.dueDate && fd.dueDate < fd.startDate) throw new Error(t('Due date cannot be before start date.'));
      const p = byId('projects', fd.projectId);
      const est = Number($('#ntEst').value) || 0;
      const sel = propose ? [{ id: S.me.id, hours: est }] : readAss();
      const st = propose ? 'todo' : (status || 'todo');
      const parts = {};
      sel.forEach((x) => { parts[x.id] = { hours: x.hours, status: 'todo', progress: 0, completedAt: null, ...(st !== 'todo' ? statusChanges({ status: 'todo', progress: 0 }, st) : {}) }; });
      const top = sel.length ? C.rollUp(parts) : { status: st, progress: 0, completedAt: null, ...(st !== 'todo' ? statusChanges({ status: 'todo', progress: 0 }, st) : {}) };
      await C.save('tasks', null, {
        projectId: p.id, teamId: p.teamId || null, phaseId: fd.phaseId || null, title: fd.title.trim(), description: fd.description, categoryId: fd.categoryId || null,
        assigneeIds: sel.map((x) => x.id), parts, assigneeId: null, leadId: propose ? null : (fd.leadId || null), priority: fd.priority,
        ...(propose ? {} : { assignedAt: Object.fromEntries(sel.map((x) => [x.id, Date.now()])), assignedBy: Object.fromEntries(sel.map((x) => [x.id, S.me.id])) }),
        approval: propose ? 'pending' : 'approved', ...top,
        startDate: fd.startDate || null, dueDate: fd.dueDate || null, estHours: sel.length ? sel.reduce((a, x) => a + x.hours, 0) : est, effort: 0,
        createdBy: S.me.id, createdAt: Date.now(),
      });
      toast(propose ? t('Sent for approval.') : t('Task created.'));
    },
  });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-logedit]');
  if (!b) return;
  e.stopPropagation();
  const l = byId('timelogs', b.dataset.logedit);
  if (l && C.canEditLog(l)) logTimeModal({ log: l });
});
// =================================================================== log time modal
function logTimeModal({ taskId, projectId, log, memberId, hours, title, intro } = {}) {
  const editing = !!log;
  const mine = (tk) => C.isAssigned(tk, S.me.id) || tk.leadId === S.me.id;
  const keepTask = log?.taskId || taskId;
  const taskList = tasks().filter((tk) => tk.id === keepTask || ((!C.isDone(tk)) && (mine(tk) || C.canManageTask(tk))));
  const projList = projects().filter((p) => p.id === log?.projectId || C.canManageProject(p) || tasks().some((tk) => tk.projectId === p.id && mine(tk)));
  if (log?.projectId && !projList.some((p) => p.id === log.projectId) && byId('projects', log.projectId)) projList.push(byId('projects', log.projectId));
  if (keepTask && !taskList.some((x) => x.id === keepTask) && byId('tasks', keepTask)) taskList.push(byId('tasks', keepTask));
  const tk0 = byId('tasks', log?.taskId || taskId);
  const p0 = tk0 ? tk0.projectId : (log?.projectId || projectId || projList[0]?.id);
  const people = C.isManager() ? activeMembers().filter((m) => C.canManageTeam(m.teamId) || m.id === S.me.id) : [S.me];
  if (editing && !people.some((m) => m.id === log.memberId) && byId('members', log.memberId)) people.push(byId('members', log.memberId));
  modal({
    title: title || (editing ? t('Edit time entry') : t('Log time')),
    body: `${intro ? `<p class="small muted" style="margin-top:0">${esc(intro)}</p>` : ''}<div class="form-grid">
      ${C.isManager() ? `<label class="field full">${esc(t('Person'))}<select name="memberId">${options(people.map((m) => [m.id, m.name]), log?.memberId || memberId || S.me.id)}</select></label>` : ''}
      <label class="field">${esc(t('Project'))}<select name="projectId" id="ltProj">${options(projList.map((p) => [p.id, p.name]), p0)}</select></label>
      <label class="field">${esc(t('Task'))}<select name="taskId" id="ltTask"></select></label>
      <label class="field">${esc(t('Date'))}<input type="date" name="date" value="${esc(log?.date || today())}" ${C.isManager() ? '' : `max="${today()}"`}></label>
      <label class="field">${esc(t('Hours'))}<input type="number" name="hours" min="0.25" max="24" step="0.25" value="${esc(log?.hours ?? hours ?? 1)}" required></label>
      <label class="field full">${esc(t('Note'))}<input type="text" name="note" value="${esc(log?.note || '')}" placeholder="${esc(t('What did you work on?'))}"></label>
    </div>`,
    submit: editing ? t('Save') : t('Log time'),
    onOpen: (f) => {
      const fill = () => {
        const pid = $('#ltProj', f).value;
        $('#ltTask', f).innerHTML = options(taskList.filter((x) => x.projectId === pid).map((x) => [x.id, x.title]), log?.taskId || taskId, { empty: t('(Project-level work)') });
      };
      $('#ltProj', f).addEventListener('change', fill); fill();
    },
    onSubmit: async (fd) => {
      const hours = Number(fd.hours);
      if (!(hours > 0 && hours <= 24)) throw new Error(t('Hours must be between 0.25 and 24.'));
      if (!fd.projectId) throw new Error(t('Choose a project.'));
      if (!C.isManager() && fd.date > today()) throw new Error(t('You cannot log hours for a future date.'));
      const who = byId('members', fd.memberId || S.me.id);
      const data = { memberId: who.id, teamId: who.teamId || null, projectId: fd.projectId, taskId: fd.taskId || null, date: fd.date, hours, note: fd.note || '' };
      // an edit keeps the team the entry was logged under, unless it is moved to another person
      if (editing && who.id === log.memberId) data.teamId = log.teamId ?? null;
      if (editing && who.id !== log.memberId && !C.canEditLog({ memberId: who.id, teamId: data.teamId })) throw new Error(t('You can only edit time of people in your team.'));
      if (editing) await C.save('timelogs', log.id, { ...data, editedBy: S.me.id, editedAt: Date.now() });
      else await C.save('timelogs', null, { ...data, createdAt: C.serverTimestamp() });
      toast(t('Time saved.'));
    },
  });
}

// =================================================================== task requests (Member proposals)
function requestsCard() {
  const reqs = C.taskRequests().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (!reqs.length) return '';
  const mine = (x) => x.createdBy === S.me.id;
  const pendingForMe = reqs.filter((x) => x.approval === 'pending' && C.canManageTask(x)).length;
  return `<div class="card" style="margin-bottom:16px;border-color:#d9cffc"><div class="card-head"><h2>📝 ${esc(t('Task requests'))}</h2>${pendingForMe ? `<span class="count-badge red">${pendingForMe}</span>` : ''}<span class="grow"></span><span class="small muted">${esc(t('Tasks proposed by Members, waiting for approval'))}</span></div>
    <div class="table-wrap"><table class="tbl"><tbody>${reqs.map((x) => `<tr class="click" data-req="${esc(x.id)}">
      <td><b>${esc(x.title)}</b><div class="small muted">${esc(byId('projects', x.projectId)?.name || '')}</div></td>
      <td>${person(x.createdBy)}</td><td>${flag(x.priority)}</td>
      <td class="nowrap small">${esc(fmtDate(x.startDate))} → ${esc(fmtDate(x.dueDate))}<br><span class="muted">${fmtHours(x.estHours)}</span></td>
      <td>${x.approval === 'rejected' ? `<span class="tag st-at_risk">${esc(t('Rejected'))}</span>${x.rejectReason ? `<div class="small muted">${esc(x.rejectReason)}</div>` : ''}` : `<span class="tag st-on_hold">${esc(t('Waiting for approval'))}</span>`}</td>
      <td class="nowrap right">${x.approval === 'pending' && C.canManageTask(x)
    ? `<button class="btn sm" data-approve="${esc(x.id)}">✓ ${esc(t('Approve'))}</button> <button class="btn sm danger" data-reject="${esc(x.id)}">✕ ${esc(t('Reject'))}</button>`
    : mine(x) ? `<button class="btn sm" data-withdraw="${esc(x.id)}">${esc(x.approval === 'pending' ? t('Withdraw') : t('Dismiss'))}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
}
// editedFields: in the task drawer, returns the edited details so Approve saves them too (null = invalid, don't approve)
function bindRequests(el, editedFields) {
  $$('[data-req]', el).forEach((r) => r.addEventListener('click', (e) => { if (!e.target.closest('button')) openTask(r.dataset.req); }));
  $$('[data-approve]', el).forEach((b) => b.addEventListener('click', () => {
    const extra = editedFields ? editedFields() : {};
    if (extra) approveTask(b.dataset.approve, extra);
  }));
  $$('[data-reject]', el).forEach((b) => b.addEventListener('click', () => rejectTask(b.dataset.reject)));
  $$('[data-withdraw]', el).forEach((b) => b.addEventListener('click', () => C.remove('tasks', b.dataset.withdraw).catch((er) => toast(errMsg(er), true))));
}
async function approveTask(id, extra = {}) {
  const leadId = extra.leadId || byId('tasks', id)?.leadId || S.me.id;
  try { await C.save('tasks', id, { ...extra, leadId, approval: 'approved', approvedBy: S.me.id, approvedAt: Date.now() }); toast(t('Task approved.')); } catch (e) { toast(errMsg(e), true); }
}
function rejectTask(id) {
  modal({
    title: t('Reject task request'),
    body: `<label class="field">${esc(t('Reason (optional)'))}<input type="text" name="reason"></label>`,
    submit: t('Reject'),
    onSubmit: async (fd) => { await C.save('tasks', id, { approval: 'rejected', approvedBy: S.me.id, rejectReason: fd.reason || '' }); },
  });
}

// =================================================================== HOME / My work
function viewHome(main) {
  const td = today(), wkEnd = C.endOfWeek(td), moEnd = C.endOfMonth(td);
  const scope = ui.homeScope || 'me';
  const myOpen = (tk) => { const pt = C.partOf(tk, S.me.id); return !!pt && !C.partDone(pt); };
  const inScope = (tk) => scope === 'me' ? (myOpen(tk) || (C.isManager() && tk.leadId === S.me.id))
    : scope === 'team' ? (C.canManageTask(tk) || C.assigneeIds(tk).some((id) => byId('members', id)?.teamId === C.myTeam())) : true;
  const open = tasks().filter((x) => !C.isDone(x) && inScope(x)).sort(sortTasks);
  const overdue = open.filter((x) => x.dueDate && x.dueDate < td);
  const dueToday = open.filter((x) => x.dueDate === td);
  const dueWeek = open.filter((x) => x.dueDate > td && x.dueDate <= wkEnd);
  const dueMonth = open.filter((x) => x.dueDate > wkEnd && x.dueDate <= moEnd);
  const hoursWeek = rows('timelogs').filter((l) => l.memberId === S.me.id && l.date >= C.startOfWeek(td) && l.date <= wkEnd).reduce((s, l) => s + Number(l.hours || 0), 0);
  const projDue = projects().filter((p) => p.status !== 'completed' && p.dueDate && p.dueDate <= moEnd).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const hr = new Date().getHours();
  const greet = hr < 12 ? t('Good morning') : hr < 18 ? t('Good afternoon') : t('Good evening');
  const item = (tk) => {
    const p = byId('projects', tk.projectId);
    return `<div class="due-item" data-task="${esc(tk.id)}">${statusIcon(tk.status)}<div class="body"><div class="t">${esc(tk.title)}</div>
      <div class="s">${esc(p?.name || '')}${scope !== 'me' ? ' · ' + esc(assigneeNames(tk) || t('Unassigned')) : ''}</div></div>
      <span class="d ${C.isOverdue(tk) ? 'red' : ''}">${esc(tk.dueDate === td ? t('today') : fmtDate(tk.dueDate))}</span></div>`;
  };
  const col = (title, list, red) => `<div class="card"><div class="card-head"><h2>${esc(title)}</h2><span class="count-badge ${red && list.length ? 'red' : ''}">${list.length}</span></div>
    <div class="due-list">${list.slice(0, 40).map(item).join('') || `<div class="muted small">${esc(t('Nothing due.'))}</div>`}</div></div>`;
  const myLeave = rows('timeoff').filter((r) => r.memberId === S.me.id && r.end >= td).sort((a, b) => a.start.localeCompare(b.start));
  const pending = rows('timeoff').filter((r) => r.status === 'pending' && canReviewLeave(r));
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(greet)}, ${esc(S.me.name)}</h1>
      <div class="subtitle">${esc(new Date().toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div></div>
      ${C.isManager() ? `<div class="seg" id="scope"><button data-s="me" class="${scope === 'me' ? 'on' : ''}">${esc(t('Mine'))}</button>${C.myTeam() ? `<button data-s="team" class="${scope === 'team' ? 'on' : ''}">${esc(t('My team'))}</button>` : ''}<button data-s="all" class="${scope === 'all' ? 'on' : ''}">${esc(t('Everyone'))}</button></div>` : ''}
      ${C.isManager() ? `<button class="btn" id="hPin">📌 ${esc(t('Pin a notice'))}</button>` : ''}
      <button class="btn primary" id="hLog">+ ${esc(t('Log time'))}</button>
    </div>
    <div class="stat-strip">
      <div class="kpi ${overdue.length ? 'alert' : ''}"><span class="lbl">⚠ ${esc(t('Overdue'))}</span><span class="val">${overdue.length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Due today'))}</span><span class="val">${dueToday.length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Due this week'))}</span><span class="val">${dueWeek.length + dueToday.length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Due this month'))}</span><span class="val">${dueMonth.length + dueWeek.length + dueToday.length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('My hours this week'))}</span><span class="val">${fmtHours(hoursWeek)}</span><span class="sub">${esc(t('of {n}h available', { n: S.me.weeklyHours || 40 }))}</span></div>
    </div>
    ${noticesCard()}
    ${notificationsCard()}
    ${requestsCard()}
    ${overdue.length ? `<div class="card" style="margin-bottom:16px;border-color:#f3b4b4"><div class="card-head"><h2 class="red">⚠ ${esc(t('Overdue'))}</h2><span class="count-badge red">${overdue.length}</span></div><div class="due-list">${overdue.map(item).join('')}</div></div>` : ''}
    <div class="due-cols">
      ${col(t('Due today'), dueToday, true)}
      ${col(t('Later this week'), dueWeek)}
      ${col(t('Later this month'), dueMonth)}
    </div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><div class="card-head"><h2>${esc(t('Projects due this month'))}</h2></div>
        ${projDue.length ? `<div class="table-wrap"><table class="tbl"><tbody>${projDue.map((p) => `<tr class="click" data-proj="${esc(p.id)}"><td>${projectTag(p)}</td><td>${projectStatusTag(p.status)}</td><td class="nowrap ${p.dueDate < td ? 'red' : ''}">${esc(fmtDate(p.dueDate))}</td><td style="width:140px">${progress(C.projectProgress(p.id))}</td></tr>`).join('')}</tbody></table></div>` : `<div class="muted small">${esc(t('No project deadlines this month.'))}</div>`}
      </div>
      <div class="card"><div class="card-head"><h2>${esc(C.isManager() && pending.length ? t('Leave requests waiting for you') : t('My upcoming leave'))}</h2><span class="grow"></span><a href="#/workforce/leave">${esc(t('Open'))} →</a></div>
        ${(C.isManager() && pending.length ? pending : myLeave).slice(0, 6).map((r) => `<div class="due-item" onclick="location.hash='#/workforce/leave'">${avatar(byId('members', r.memberId))}<div class="body"><div class="t">${esc(byId('members', r.memberId)?.name || '')} · ${esc(leaveLabel(r.type))}</div><div class="s">${esc(fmtDate(r.start))} → ${esc(fmtDate(r.end))}</div></div>${leaveStatusTag(r.status)}</div>`).join('') || `<div class="muted small">${esc(t('Nothing planned.'))}</div>`}
      </div>
    </div>`;
  $$('#scope button', main).forEach((b) => b.addEventListener('click', () => { ui.homeScope = b.dataset.s; remember(); render(); }));
  $('#hLog', main).addEventListener('click', () => logTimeModal());
  $('#hPin', main)?.addEventListener('click', () => noticeModal());
  bindNotices(main);
  bindRequests(main);
  $$('[data-proj]', main).forEach((r) => r.addEventListener('click', () => { location.hash = `#/projects/${r.dataset.proj}`; }));
  bindTaskRows(main);
}

// =================================================================== PROJECTS
function viewProjects(main, r) {
  if (r.a) return viewProject(main, r.a, r.b || 'list');
  const st = ui.pStatus || 'open', tm = ui.pTeam || '', q = (ui.pQ || '').toLowerCase(), mode = ui.pMode || 'cards';
  let list = projects().filter((p) => (st === 'open' ? p.status !== 'completed' : !st || p.status === st) && (!tm || p.teamId === tm) && (!q || p.name.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q)));
  list = orderProjects(list);
  const custom = (S.me.projOrder || []).length > 0;
  const canCreate = C.isLeader() || (C.isSup() && C.myTeam());
  const drafts = C.draftProjects().filter((p) => !tm || p.teamId === tm);
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Projects'))}</h1><div class="subtitle">${esc(t('{n} projects', { n: list.length }))}</div></div>
      <div class="seg" id="pMode"><button data-m="cards" class="${mode === 'cards' ? 'on' : ''}">${esc(t('Cards'))}</button><button data-m="timeline" class="${mode === 'timeline' ? 'on' : ''}">${esc(t('Timeline'))}</button></div>
      ${canCreate ? `<button class="btn primary" id="newProj">+ ${esc(t('New project'))}</button>` : ''}</div>
    <div class="filters">
      ${mode === 'cards' ? `<span class="small muted" style="align-self:center">↕ ${esc(t('Drag cards to put them in your own order.'))}</span>${custom ? `<button class="btn sm" id="pOrderReset" title="${esc(t('Go back to sorting by deadline'))}">${esc(t('Sort by deadline'))}</button>` : ''}` : ''}
      <input type="search" id="pQ" placeholder="${esc(t('Search projects'))}" value="${esc(ui.pQ || '')}">
      <select id="pStatus">${options([['open', t('All open')], ['', t('All statuses')], ...PROJECT_STATUSES.map((s) => [s, projectStatusLabel(s)])], st)}</select>
      <select id="pTeam">${options(teams().map((x) => [x.id, x.name]), tm, { empty: t('All teams') })}</select>
    </div>
    ${drafts.length ? `<div class="card" style="margin-bottom:16px;border-style:dashed"><div class="card-head"><h2>📝 ${esc(t('Drafts'))}</h2><span class="count-badge">${drafts.length}</span><span class="grow"></span><span class="small muted">${esc(t('Only you see your drafts and their tasks. Publish one when it is ready.'))}</span></div><div class="proj-grid">${drafts.map(projectCard).join('')}</div></div>` : ''}
    <div id="pBody"></div>`;
  $$('.card [data-proj]', main).forEach((c) => c.addEventListener('click', () => { location.hash = `#/projects/${c.dataset.proj}`; }));
  const body = $('#pBody', main);
  if (mode === 'timeline') {
    renderGantt(body, [{ key: 'all', label: t('Projects'), color: '#111418', items: list.map((p) => ({ id: p.id, label: p.name, start: p.startDate, end: p.dueDate, progress: C.projectProgress(p.id), color: p.color, overdue: p.status !== 'completed' && p.dueDate && p.dueDate < today() })) }],
      (id) => { location.hash = `#/projects/${id}`; });
  } else {
    body.innerHTML = list.length ? `<div class="proj-grid" id="pGrid">${list.map(projectCard).join('')}</div>` : `<div class="card empty">${esc(t('No projects match.'))}</div>`;
    $$('[data-proj]', body).forEach((c) => c.addEventListener('click', () => { if (!c.dataset.dragged) location.hash = `#/projects/${c.dataset.proj}`; }));
    if (list.length) sortableCards($('#pGrid', body), list.map((p) => p.id));
  }
  $('#pQ', main).addEventListener('input', (e) => { ui.pQ = e.target.value; remember(); clearTimeout(viewProjects.tm); viewProjects.tm = setTimeout(() => { render(); $('#pQ')?.focus(); const el = $('#pQ'); if (el) el.selectionStart = el.value.length; }, 250); });
  $('#pStatus', main).addEventListener('change', (e) => { ui.pStatus = e.target.value; remember(); render(); });
  $('#pTeam', main).addEventListener('change', (e) => { ui.pTeam = e.target.value; remember(); render(); });
  $$('#pMode button', main).forEach((b) => b.addEventListener('click', () => { ui.pMode = b.dataset.m; remember(); render(); }));
  $('#newProj', main)?.addEventListener('click', () => projectModal());
  $('#pOrderReset', main)?.addEventListener('click', async () => { try { await C.save('members', S.me.id, { projOrder: [] }); } catch (e) { toast(errMsg(e), true); } });
}
// each person keeps their own order of project cards (members.projOrder); projects not placed yet follow, by deadline
function orderProjects(list) {
  const rank = new Map((S.me.projOrder || []).map((id, i) => [id, i]));
  return [...list].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : Infinity, rb = rank.has(b.id) ? rank.get(b.id) : Infinity;
    return ra !== rb ? ra - rb : (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
  });
}
// drag project cards to reorder them: mouse starts after a small move, touch after a short press
function sortableCards(grid, shownIds) {
  $$('.pcard', grid).forEach((card) => {
    card.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('a,button,input,select')) return;
      const sx = e.clientX, sy = e.clientY, touch = e.pointerType !== 'mouse';
      let active = false, timer = null;
      delete card.dataset.dragged;
      const start = () => {
        active = true; S.dragging = true; card.classList.add('dragging'); grid.classList.add('sorting');
      };
      const noScroll = (ev) => { if (active) ev.preventDefault(); };
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        if (!active) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          if (touch) { cleanup(); return; } // a touch that moves before the press is long enough scrolls the page
          start();
        }
        const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.pcard');
        if (!over || over === card || over.parentElement !== grid) return;
        const r = over.getBoundingClientRect();
        const after = r.width > r.height * 1.5 ? ev.clientY > r.top + r.height / 2 : ev.clientX > r.left + r.width / 2 || ev.clientY > r.bottom;
        grid.insertBefore(card, after ? over.nextSibling : over);
      };
      const cleanup = () => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        document.removeEventListener('touchmove', noScroll);
      };
      const up = async (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        cleanup();
        if (!active) return;
        card.classList.remove('dragging'); grid.classList.remove('sorting'); S.dragging = false;
        card.dataset.dragged = '1'; setTimeout(() => { delete card.dataset.dragged; }, 50); // swallow the click that ends the drag
        const now = $$('.pcard', grid).map((c) => c.dataset.proj);
        if (now.join() === shownIds.join()) return;
        // the cards on screen may be filtered: keep every other project where it was and refill the shown slots
        const all = orderProjects(projects()).map((p) => p.id), shown = new Set(now);
        let k = 0;
        const order = all.map((id) => (shown.has(id) ? now[k++] : id));
        try { await C.save('members', S.me.id, { projOrder: order.slice(0, 500) }); } catch (er) { toast(errMsg(er), true); render(); }
      };
      // listen on the window: moving the card in the page would drop a pointer capture
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      if (touch) { document.addEventListener('touchmove', noScroll, { passive: false }); timer = setTimeout(start, 350); }
    });
  });
}
function projectCard(p) {
  const ts = C.projectTasks(p.id);
  const done = ts.filter(C.isDone).length, od = ts.filter(C.isOverdue).length;
  const late = p.status !== 'completed' && p.dueDate && p.dueDate < today();
  return `<div class="pcard" style="--c:${esc(p.color)}" data-proj="${esc(p.id)}">
    <div class="row"><span class="nm">${esc(p.name)}</span><span class="grow"></span>${p.draft ? `<span class="tag draft">${esc(t('Draft'))}</span>` : projectStatusTag(p.status)}</div>
    <div class="row small">${p.code ? `<span class="chip">${esc(p.code)}</span>` : ''}${teamTag(p.teamId)}<span class="grow"></span>${person(p.ownerId)}</div>
    <dl class="kv"><dt>${esc(t('Dates'))}</dt><dd>${esc(fmtDate(p.startDate, true))} → <span class="${late ? 'red' : ''}">${esc(fmtDate(p.dueDate, true))}</span></dd>
      <dt>${esc(t('Deadline'))}</dt><dd class="${late ? 'red' : ''}">${p.status === 'completed' ? esc(t('Completed')) : esc(relDue(p.dueDate))}</dd>
      <dt>${esc(t('Tasks'))}</dt><dd>${done}/${ts.length} ${esc(t('done'))}${od ? ` · <span class="red">${od} ${esc(t('overdue'))}</span>` : ''}</dd></dl>
    ${progress(C.projectProgress(p.id))}
    ${p.notes ? `<div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">📝 ${esc(p.notes.split('\n')[0])}</div>` : ''}
  </div>`;
}
function projectModal(p) {
  const editing = !!p;
  const teamChoices = C.isLeader() ? teams() : teams().filter((x) => x.id === C.myTeam());
  modal({
    title: editing ? t('Edit project') : t('New project'),
    body: `<div class="form-grid">
      <label class="field full">${esc(t('Project name'))}<input type="text" name="name" value="${esc(p?.name || '')}" required></label>
      <label class="field">${esc(t('Code'))}<input type="text" name="code" maxlength="10" value="${esc(p?.code || '')}"></label>
      <label class="field">${esc(t('Status'))}<select name="status">${options(PROJECT_STATUSES.map((s) => [s, projectStatusLabel(s)]), p?.status || 'planning')}</select></label>
      <label class="field">${esc(t('Team'))}<select name="teamId">${options(teamChoices.map((x) => [x.id, x.name]), editing ? p.teamId : (C.myTeam() || teams()[0]?.id), C.isLeader() ? { empty: t('No team (Leader only)') } : {})}</select></label>
      <label class="field">${esc(t('Owner'))}<select name="ownerId">${options(activeMembers().filter((m) => m.role !== 'member').map((m) => [m.id, m.name]), p?.ownerId || S.me.id)}</select></label>
      <label class="field">${esc(t('Start date'))}<input type="date" name="startDate" value="${esc(p?.startDate || today())}"></label>
      <label class="field">${esc(t('Due date'))}<input type="date" name="dueDate" value="${esc(p?.dueDate || addDays(today(), 30))}"></label>
      <label class="field full">${esc(t('Color'))}<div style="display:flex;gap:8px">${PALETTE.map((c) => `<label style="cursor:pointer"><input type="radio" name="color" value="${c}" ${(p?.color || PALETTE[0]) === c ? 'checked' : ''} style="display:none"><span class="avatar" style="background:${c};outline:${(p?.color || PALETTE[0]) === c ? '3px solid #111418' : 'none'}" onclick="this.parentElement.parentElement.querySelectorAll('.avatar').forEach(a=>a.style.outline='none');this.style.outline='3px solid #111418'"></span></label>`).join('')}</div></label>
      <label class="field full">${esc(t('Notes'))}<textarea name="notes">${esc(p?.notes || '')}</textarea></label>
      ${editing ? '' : `<label class="field full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="asDraft" checked style="width:auto"> ${esc(t('Save as draft: only you see it (and its tasks) until you publish it'))}</label>`}
    </div>`,
    extraButtons: editing ? `<button type="button" class="btn danger" id="delProj">${esc(t('Delete project'))}</button>` : '',
    onOpen: (f) => $('#delProj', f)?.addEventListener('click', () => confirmBox(t('Delete this project and hide all its tasks?'), async () => { await C.remove('projects', p.id); location.hash = '#/projects'; })),
    onSubmit: async (fd) => {
      if (!fd.name.trim()) throw new Error(t('Project name is required.'));
      if (fd.startDate && fd.dueDate && fd.dueDate < fd.startDate) throw new Error(t('Due date cannot be before start date.'));
      const data = { name: fd.name.trim(), code: fd.code.trim(), status: fd.status, teamId: fd.teamId || null, ownerId: fd.ownerId || null, startDate: fd.startDate || null, dueDate: fd.dueDate || null, color: fd.color || PALETTE[0], notes: fd.notes };
      if (editing) {
        if (data.teamId !== p.teamId) { // move tasks along with the project
          const b = C.batch();
          b.set('projects', p.id, data);
          rows('tasks').filter((x) => x.projectId === p.id).forEach((x) => b.set('tasks', x.id, { teamId: data.teamId }));
          await b.commit();
        } else await C.save('projects', p.id, data);
      } else {
        const ph = [['Preparation', '#6a4ce2'], ['Execution', '#ee7fac'], ['Closing', '#00b894']].map(([n, c], i) => ({ id: 'ph' + Date.now().toString(36) + i, name: t(n), color: c }));
        const id = await C.save('projects', null, { ...data, phases: ph, draft: !!fd.asDraft, createdAt: Date.now(), createdBy: S.me.id });
        location.hash = `#/projects/${id}`;
      }
    },
  });
}

function viewProject(main, id, tab) {
  const p = byId('projects', id);
  if (!p || p.del || (p.draft && !C.isMyDraft(p)) || (!p.draft && !projects().some((x) => x.id === p.id))) { main.innerHTML = `<div class="card empty">${esc(t('Project not found.'))} <a href="#/projects">${esc(t('Back to projects'))}</a></div>`; return; }
  const mgr = C.canManageProject(p);
  const ts = C.tasksOf(p.id), all = C.projectTasks(p.id);
  const hours = rows('timelogs').filter((l) => l.projectId === p.id).reduce((s, l) => s + Number(l.hours || 0), 0);
  const late = p.status !== 'completed' && p.dueDate && p.dueDate < today();
  const tabs = [['list', t('List')], ['board', t('Board')], ['timeline', t('Timeline')], ['notes', t('Notes')], ['time', t('Time')]];
  main.innerHTML = `
    <div class="page-head"><a href="#/projects" class="btn ghost icon" aria-label="${esc(t('Back'))}">←</a>
      <div class="grow"><h1><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${esc(p.color)};margin-right:8px"></span>${esc(p.name)} ${projectStatusTag(p.status)}</h1>
      <div class="subtitle">${teamTag(p.teamId)} · ${esc(t('Owner'))}: ${esc(byId('members', p.ownerId)?.name || '-')} · ${esc(fmtDate(p.startDate, true))} → <span class="${late ? 'red' : ''}">${esc(fmtDate(p.dueDate, true))} (${p.status === 'completed' ? esc(t('Completed')) : esc(relDue(p.dueDate))})</span></div></div>
      ${mgr ? `<button class="btn" id="editProj">${esc(t('Edit'))}</button><button class="btn" id="cloneProj" title="${esc(t('Copy this project, its phases and tasks into a new draft one month later'))}">⧉ ${esc(t('Clone'))}</button><button class="btn primary" id="addTask">+ ${esc(t('Add task'))}</button>` : C.canProposeTask(p) ? `<button class="btn primary" id="addTask">+ ${esc(t('Propose a task'))}</button>` : ''}
    </div>
    ${p.draft ? `<div class="card" style="margin-bottom:16px;background:#fff8e6;border-color:#f2d58a;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span class="tag draft">${esc(t('Draft'))}</span><span class="grow small">${esc(t('Only you see this draft and its tasks. It stays out of dashboards and reports. Check names, dates and assignees, then publish it for the team.'))}</span>${C.canManageProject(p) ? `<button class="btn primary" id="pubProj">${esc(t('Publish'))}</button>` : `<span class="small muted">${esc(t('Only a Leader or the team Supervisor can publish.'))}</span>`}</div>` : ''}
    <div class="stat-strip">
      <div class="kpi"><span class="lbl">${esc(t('Progress'))}</span><span class="val">${C.projectProgress(p.id)}%</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Tasks'))}</span><span class="val">${all.length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Done'))}</span><span class="val">${all.filter(C.isDone).length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('In progress'))}</span><span class="val">${all.filter((x) => x.status === 'in_progress' || x.status === 'review').length}</span></div>
      <div class="kpi ${all.some(C.isOverdue) ? 'alert' : ''}"><span class="lbl">⚠ ${esc(t('Overdue'))}</span><span class="val">${all.filter(C.isOverdue).length}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Hours logged'))}</span><span class="val">${fmtHours(hours)}</span></div>
    </div>
    <div class="tabs">${tabs.map(([k, l]) => `<a href="#/projects/${esc(p.id)}/${k}" class="${tab === k ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>
    <div id="pTab"></div>`;
  $('#editProj', main)?.addEventListener('click', () => projectModal(p));
  $('#cloneProj', main)?.addEventListener('click', () => cloneProjectModal(p));
  $('#pubProj', main)?.addEventListener('click', () => confirmBox(t('Publish this project? Everyone in the team will see it and its tasks.'), async () => { await C.save('projects', p.id, { draft: false, publishedAt: Date.now(), publishedBy: S.me.id }); toast(t('Project published.')); }, t('Publish')));
  $('#addTask', main)?.addEventListener('click', () => newTaskModal({ projectId: p.id }));
  const el = $('#pTab', main);
  const phases = p.phases || [];
  if (tab === 'board') return renderBoard(el, ts, { projectId: p.id });
  if (tab === 'timeline') {
    const groups = phases.map((ph) => ({ key: ph.id, label: ph.name, color: ph.color, items: ts.filter((x) => x.phaseId === ph.id).sort(sortTasks) }));
    const none = ts.filter((x) => !phases.find((ph) => ph.id === x.phaseId));
    if (none.length) groups.push({ key: 'none', label: t('No phase'), color: '#6b7280', items: none });
    renderGantt(el, groups.map((g) => ({ ...g, items: g.items.map(taskBar) })), openTask);
    return;
  }
  if (tab === 'notes') {
    el.innerHTML = `<div class="card">${mgr ? `<textarea id="pNotes" style="min-height:260px">${esc(p.notes || '')}</textarea><div style="margin-top:10px"><button class="btn primary" id="saveNotes">${esc(t('Save notes'))}</button></div>`
      : `<div class="notes-box">${esc(p.notes || t('No notes yet.'))}</div>`}</div>`;
    $('#saveNotes', el)?.addEventListener('click', async () => { try { await C.save('projects', p.id, { notes: $('#pNotes', el).value }); toast(t('Saved.')); } catch (e) { toast(errMsg(e), true); } });
    return;
  }
  if (tab === 'time') {
    const logs = rows('timelogs').filter((l) => l.projectId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    const byPerson = {};
    logs.forEach((l) => { byPerson[l.memberId] = (byPerson[l.memberId] || 0) + Number(l.hours || 0); });
    const max = Math.max(1, ...Object.values(byPerson));
    el.innerHTML = `<div class="grid g2"><div class="card"><h2>${esc(t('Hours by person'))}</h2>
      ${Object.entries(byPerson).sort((a, b) => b[1] - a[1]).map(([mid, h]) => `<div class="hbar-row"><span class="nm">${esc(byId('members', mid)?.name || '?')}</span><div class="stack"><i style="width:${(h / max) * 100}%;background:${esc(p.color)}"></i></div><span class="small right">${fmtHours(h)}</span></div>`).join('') || `<div class="muted">${esc(t('No time logged yet.'))}</div>`}</div>
      <div class="card"><h2>${esc(t('Latest entries'))}</h2><div class="table-wrap"><table class="tbl"><tbody>${logs.slice(0, 30).map((l) => `<tr><td class="nowrap">${esc(fmtDate(l.date))}</td><td>${person(l.memberId)}</td><td class="small">${esc(byId('tasks', l.taskId)?.title || t('(Project-level work)'))}</td><td>${fmtHours(l.hours)}</td><td class="right">${C.canEditLog(l) ? `<button class="btn ghost sm" data-logedit="${esc(l.id)}" title="${esc(t('Edit time entry'))}">✎</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div></div>`;
    return;
  }
  // list (grouped by phase)
  const groups = phases.map((ph) => ({
    key: p.id + ph.id, label: ph.name, color: ph.color, items: ts.filter((x) => x.phaseId === ph.id).sort(sortTasks),
    addTask: mgr ? ph.id : null,
    extra: mgr ? `<button class="btn ghost sm" data-editphase="${esc(ph.id)}" title="${esc(t('Edit phase'))}">✎</button>` : '',
  }));
  const none = ts.filter((x) => !phases.find((ph) => ph.id === x.phaseId));
  if (none.length) groups.push({ key: p.id + 'none', label: t('No phase'), color: '#6b7280', items: none.sort(sortTasks) });
  el.innerHTML = groupedList(groups) + (mgr ? `<div style="margin-top:12px"><button class="btn" id="addPhase">+ ${esc(t('Add phase'))}</button></div>` : '');
  bindTaskRows(el);
  $$('[data-addtask]', el).forEach((b) => b.addEventListener('click', () => newTaskModal({ projectId: p.id, phaseId: b.dataset.addtask })));
  $('#addPhase', el)?.addEventListener('click', () => phaseModal(p));
  $$('[data-editphase]', el).forEach((b) => b.addEventListener('click', () => phaseModal(p, phases.find((x) => x.id === b.dataset.editphase))));
}
// copy a project with its phases and tasks into a new draft, all dates one month later
function cloneProjectModal(p) {
  const src = C.tasksOf(p.id);
  modal({
    title: t('Clone project'),
    body: `<p class="small muted" style="margin-top:0">${esc(t('A new draft is created with the same phases, tasks, assignees and hours. All dates move one month later, and status and progress start from zero. Only you see it until you publish it.'))}</p>
      <div class="form-grid"><label class="field full">${esc(t('Project name'))}<input type="text" name="name" value="${esc(p.name + ' ' + t('(copy)'))}" required></label>
      <div class="field full small muted">${esc(t('{n} tasks will be copied.', { n: src.length }))}</div></div>`,
    submit: t('Create draft'),
    onSubmit: async (fd) => {
      if (!fd.name.trim()) throw new Error(t('Project name is required.'));
      const m1 = (d) => (d ? C.addMonths(d, 1) : null);
      const pid = C.newId('projects');
      let b = C.batch(), n = 0;
      b.set('projects', pid, {
        name: fd.name.trim(), code: p.code || '', status: 'planning', teamId: p.teamId || null, ownerId: p.ownerId || S.me.id,
        startDate: m1(p.startDate), dueDate: m1(p.dueDate), color: p.color, notes: p.notes || '', phases: p.phases || [],
        draft: true, clonedFrom: p.id, createdAt: Date.now(), createdBy: S.me.id,
      });
      for (const x of src) {
        if (++n % 400 === 0) { await b.commit(); b = C.batch(); }
        const parts = {};
        const stillHere = (id) => { const m = byId('members', id); return !!m && !m.del && m.active !== false; };
        C.partsOf(x).filter((pt) => stillHere(pt.id)).forEach((pt) => { parts[pt.id] = { hours: pt.hours, status: 'todo', progress: 0, completedAt: null }; });
        b.set('tasks', null, {
          projectId: pid, teamId: p.teamId || null, phaseId: x.phaseId || null, title: x.title, description: x.description || '',
          assigneeIds: Object.keys(parts), parts, assigneeId: null,
          assignedAt: Object.fromEntries(Object.keys(parts).map((id) => [id, Date.now()])), assignedBy: Object.fromEntries(Object.keys(parts).map((id) => [id, S.me.id])), leadId: x.leadId || null, priority: x.priority || 'normal',
          status: 'todo', progress: 0, completedAt: null, approval: 'approved', effort: 0,
          startDate: m1(x.startDate), dueDate: m1(x.dueDate), estHours: Number(x.estHours) || 0, createdBy: S.me.id, createdAt: Date.now(),
        });
      }
      await b.commit();
      toast(t('Draft created.'));
      location.hash = `#/projects/${pid}`;
    },
  });
}
function phaseModal(p, ph) {
  const phases = [...(p.phases || [])];
  modal({
    title: ph ? t('Edit phase') : t('Add phase'),
    body: `<div class="form-grid"><label class="field">${esc(t('Phase name'))}<input type="text" name="name" value="${esc(ph?.name || '')}" required></label>
      <label class="field">${esc(t('Color'))}<select name="color">${options(PALETTE.map((c, i) => [c, ['Blue', 'Orange', 'Aqua', 'Yellow', 'Pink', 'Green', 'Violet', 'Red'].map(t)[i]]), ph?.color || PALETTE[6])}</select></label>
      ${ph ? `<label class="field">${esc(t('Position'))}<select name="pos">${options(phases.map((x, i) => [i, String(i + 1)]), phases.indexOf(ph))}</select></label>` : ''}</div>`,
    extraButtons: ph ? `<button type="button" class="btn danger" id="delPh">${esc(t('Delete phase'))}</button>` : '',
    onOpen: (f) => $('#delPh', f)?.addEventListener('click', () => confirmBox(t('Delete this phase? Its tasks move to "No phase".'), async () => { await C.save('projects', p.id, { phases: phases.filter((x) => x !== ph) }); })),
    onSubmit: async (fd) => {
      if (!fd.name.trim()) throw new Error(t('Phase name is required.'));
      if (ph) {
        const i = phases.indexOf(ph); phases.splice(i, 1);
        phases.splice(Number(fd.pos), 0, { ...ph, name: fd.name.trim(), color: fd.color });
      } else phases.push({ id: 'ph' + Date.now().toString(36), name: fd.name.trim(), color: fd.color });
      await C.save('projects', p.id, { phases });
    },
  });
}

// ---------- Kanban
// on the board, an assignee moves their own part, so compare with that
const myStatus = (tk) => (C.isAssigned(tk, S.me.id) ? C.partOf(tk, S.me.id).status : tk.status);
function renderBoard(el, ts, { projectId } = {}) {
  el.innerHTML = `<div class="kanban">${STATUSES.map((s) => {
    const list = ts.filter((x) => x.status === s).sort(sortTasks);
    return `<div class="kcol" data-col="${s}"><div class="kcol-head"><span class="dot" style="background:${STATUS_COLOR[s]}"></span>${esc(statusLabel(s))}<span class="n">${list.length}</span></div>
      ${list.map((tk) => `<div class="kcard ${C.isOverdue(tk) ? 'overdue' : ''}" data-task="${esc(tk.id)}" draggable="${C.canUpdateTaskStatus(tk) && C.isApproved(tk)}">
        <div class="ttl">${esc(tk.title)}</div>${catTag(tk) ? `<div>${catTag(tk)}</div>` : ''}
        <div class="meta">${flag(tk.priority)}<span class="sp"></span><span class="${C.isOverdue(tk) ? 'red' : ''}">📅 ${esc(fmtDate(tk.dueDate) || '-')}</span>${avatarStack(tk)}</div>
        ${s !== 'todo' ? progress(s === 'done' ? 100 : tk.progress) : ''}
        ${C.canUpdateTaskStatus(tk) ? `<select class="kmove small" data-move="${esc(tk.id)}" aria-label="${esc(t('Move to'))}" style="min-height:28px;padding:2px 6px">${options(STATUSES.map((x) => [x, '→ ' + statusLabel(x)]), myStatus(tk))}</select>` : ''}
      </div>`).join('')}
      ${projectId && C.canManageProject(byId('projects', projectId)) ? `<button class="btn ghost sm" data-addin="${s}">+ ${esc(t('Add task'))}</button>` : ''}
    </div>`;
  }).join('')}</div>`;
  let dragId = null;
  $$('.kcard', el).forEach((c) => {
    c.addEventListener('click', (e) => { if (!e.target.closest('select')) openTask(c.dataset.task); });
    c.addEventListener('dragstart', (e) => { dragId = c.dataset.task; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
  });
  $$('.kcol', el).forEach((col) => {
    col.addEventListener('dragover', (e) => { if (dragId) { e.preventDefault(); col.classList.add('drop'); } });
    col.addEventListener('dragleave', () => col.classList.remove('drop'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault(); col.classList.remove('drop');
      const tk = byId('tasks', dragId); dragId = null;
      if (tk && myStatus(tk) !== col.dataset.col) await setTaskStatus(tk, col.dataset.col);
    });
  });
  $$('[data-move]', el).forEach((s) => s.addEventListener('change', async () => {
    await setTaskStatus(byId('tasks', s.dataset.move), s.value);
  }));
  $$('[data-addin]', el).forEach((b) => b.addEventListener('click', () => newTaskModal({ projectId, status: b.dataset.addin })));
}

// ---------- Gantt
function taskBar(tk) {
  const ph = byId('projects', tk.projectId)?.phases?.find((x) => x.id === tk.phaseId);
  return { id: tk.id, label: tk.title, start: tk.startDate || tk.dueDate, end: tk.dueDate || tk.startDate, progress: C.isDone(tk) ? 100 : tk.progress, color: ph?.color || '#6a4ce2', overdue: C.isOverdue(tk), who: assigneeNames(tk) };
}
function renderGantt(el, groups, onClick) {
  const all = groups.flatMap((g) => g.items).filter((x) => x.start || x.end);
  if (!all.length) { el.innerHTML = `<div class="card empty">${esc(t('Add start and due dates to see the timeline.'))}</div>`; return; }
  let min = all.reduce((m, x) => (x.start < m ? x.start : m), all[0].start);
  let max = all.reduce((m, x) => (x.end > m ? x.end : m), all[0].end);
  const td = today();
  if (td < min) min = td; if (td > max) max = td;
  min = C.startOfWeek(addDays(min, -3)); max = addDays(C.endOfWeek(max), 7);
  const days = C.diffDays(min, max) + 1;
  const W = days > 200 ? 10 : days > 100 ? 16 : 26;
  const width = days * W;
  let months = '', dayCells = '', weekend = '';
  for (let i = 0; i < days; i++) {
    const d = addDays(min, i);
    if (i === 0 || d.endsWith('-01')) {
      const left = Math.min(days - i, C.diffDays(d, C.endOfMonth(d)) + 1);
      months += `<div style="width:${left * W}px">${esc(C.parse(d).toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { month: 'short', year: 'numeric' }))}</div>`;
    }
    const we = C.isWeekend(d);
    dayCells += `<div class="${we ? 'we' : ''}" style="width:${W}px">${W >= 16 ? Number(d.slice(8)) : ''}</div>`;
    if (we) weekend += `<div class="g-weekend" style="left:${i * W}px;width:${W}px"></div>`;
  }
  const todayX = C.diffDays(min, td) * W + W / 2;
  let rowsH = '';
  groups.forEach((g) => {
    if (groups.length > 1 || g.key !== 'all') rowsH += `<div class="g-row grp"><div class="g-label"><span class="tag solid" style="background:${esc(g.color)}">${esc(g.label)}</span><span class="muted small">${g.items.length}</span></div><div class="g-track" style="width:${width}px">${weekend}</div></div>`;
    g.items.forEach((x) => {
      const s = x.start || x.end, e = x.end || x.start;
      const left = C.diffDays(min, s) * W, w = Math.max(W, (C.diffDays(s, e) + 1) * W);
      const tipHtml = `<b>${esc(x.label)}</b><br>${esc(fmtDate(s, true))} → ${esc(fmtDate(e, true))}<br>${esc(t('Progress'))}: ${Math.round(x.progress || 0)}%${x.who ? '<br>' + esc(x.who) : ''}${x.overdue ? `<br>⚠ ${esc(t('Overdue'))}` : ''}`;
      rowsH += `<div class="g-row"><div class="g-label"><span class="t">${esc(x.label)}</span></div><div class="g-track" style="width:${width}px">${weekend}
        <div class="g-bar ${x.overdue ? 'overdue' : ''} ${s === e && W < 16 ? '' : ''}" data-gid="${esc(x.id)}" data-tip="${esc(tipHtml)}" style="left:${left}px;width:${w}px;background:${esc(x.color)}"><i style="width:${Math.round(x.progress || 0)}%"></i><span>${w > 60 ? Math.round(x.progress || 0) + '%' : ''}</span></div></div></div>`;
    });
  });
  el.innerHTML = `<div class="gantt"><div class="gantt-inner" style="width:${width + 260}px">
    <div class="g-head"><div class="g-label">${esc(t('Name'))}</div><div class="g-scale" style="width:${width}px"><div class="g-months">${months}</div><div class="g-days">${dayCells}</div></div></div>
    <div style="position:relative">${rowsH}<div class="g-today" style="left:${260 + todayX}px"></div></div>
  </div></div>
  <div class="legend" style="margin-top:8px"><span><span class="sw" style="background:#d92d2e"></span>${esc(t('Today'))}</span><span><span class="sw" style="background:#fff;box-shadow:0 0 0 2px #d92d2e"></span>${esc(t('Overdue'))}</span><span>${esc(t('Darker part of a bar = progress'))}</span></div>`;
  $$('[data-gid]', el).forEach((b) => b.addEventListener('click', () => onClick(b.dataset.gid)));
  const g = $('.gantt', el);
  g.scrollLeft = Math.max(0, todayX - 200);
  bindTips(el);
}

// =================================================================== TASKS (all)
function viewTasks(main) {
  const f = ui.tf || (ui.tf = { who: C.isManager() ? (C.isSup() ? 'team' : '') : 'me', status: 'open', due: '', project: '', priority: '', group: 'project', q: '', view: 'list' });
  const td = today();
  // a category filter that points at a deleted category would hide everything with no way to clear it
  if (f.cat && f.cat !== 'none' && !C.categories().some((c) => c.id === f.cat)) f.cat = '';
  let list = tasks().filter((tk) => {
    const ids = C.assigneeIds(tk);
    if (f.who === 'me' && !ids.includes(S.me.id)) return false;
    if (f.who === 'team' && !(tk.teamId === C.myTeam() || ids.some((id) => byId('members', id)?.teamId === C.myTeam()))) return false;
    if (f.who === 'none' && ids.length) return false;
    if (f.who && !['me', 'team', 'none'].includes(f.who) && !ids.includes(f.who)) return false;
    if (f.status === 'open' && C.isDone(tk)) return false;
    if (f.status && f.status !== 'open' && tk.status !== f.status) return false;
    if (f.project && tk.projectId !== f.project) return false;
    if (f.priority && tk.priority !== f.priority) return false;
    if (f.cat === 'none' ? C.categoryOf(tk) && !C.categoryOf(tk).del : f.cat && tk.categoryId !== f.cat) return false;
    if (f.due === 'overdue' && !C.isOverdue(tk)) return false;
    if (f.due === 'missed' && !C.missedDeadline(tk)) return false;
    if (f.due === 'today' && tk.dueDate !== td) return false;
    if (f.due === 'week' && !(tk.dueDate >= C.startOfWeek(td) && tk.dueDate <= C.endOfWeek(td))) return false;
    if (f.due === 'month' && !(tk.dueDate >= C.startOfMonth(td) && tk.dueDate <= C.endOfMonth(td))) return false;
    if (f.q && !tk.title.toLowerCase().includes(f.q.toLowerCase())) return false;
    return true;
  }).sort(sortTasks);
  const canCreate = projects().some((p) => C.canManageProject(p));
  const canPropose = !canCreate && projects().some(C.canProposeTask);
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Tasks'))}</h1><div class="subtitle">${esc(t('{n} tasks', { n: list.length }))}</div></div>
      <div class="seg" id="tView"><button data-v="list" class="${f.view === 'list' ? 'on' : ''}">${esc(t('List'))}</button><button data-v="board" class="${f.view === 'board' ? 'on' : ''}">${esc(t('Board'))}</button></div>
      ${canCreate || canPropose ? `<button class="btn primary" id="newTask">+ ${esc(canCreate ? t('New task') : t('Propose a task'))}</button>` : ''}</div>
    ${requestsCard()}
    <div class="filters">
      <input type="search" data-f="q" placeholder="${esc(t('Search tasks'))}" value="${esc(f.q)}">
      <select data-f="who">${options([['', t('Everyone')], ['me', t('Assigned to me')], ...(C.myTeam() ? [['team', t('My team')]] : []), ['none', t('Unassigned')], ...activeMembers().map((m) => [m.id, m.name])], f.who)}</select>
      <select data-f="status">${options([['open', t('All open')], ['', t('All statuses')], ...STATUSES.map((s) => [s, statusLabel(s)])], f.status)}</select>
      <select data-f="due">${options([['', t('Any due date')], ['overdue', t('Overdue')], ['missed', t('Missed deadline (incl. finished late)')], ['today', t('Due today')], ['week', t('Due this week')], ['month', t('Due this month')]], f.due)}</select>
      <select data-f="project">${options(projects().map((p) => [p.id, p.name]), f.project, { empty: t('All projects') })}</select>
      <select data-f="priority">${options(PRIORITIES.map((p) => [p, priorityLabel(p)]), f.priority, { empty: t('Any priority') })}</select>
      ${C.categories().length ? `<select data-f="cat">${options([...C.categories().map((c) => [c.id, c.name]), ['none', t('No category')]], f.cat || '', { empty: t('All categories') })}</select>` : ''}
      ${f.view === 'list' ? `<select data-f="group">${options([['project', t('Group by project')], ['status', t('Group by status')], ['assignee', t('Group by assignee')], ['priority', t('Group by priority')], ['category', t('Group by category')]], f.group)}</select>` : ''}
    </div><div id="tBody"></div>`;
  const body = $('#tBody', main);
  if (f.view === 'board') renderBoard(body, list);
  else {
    let groups;
    if (f.group === 'status') groups = STATUSES.map((s) => ({ key: 'st' + s, label: statusLabel(s), color: STATUS_COLOR[s], items: list.filter((x) => x.status === s) }));
    else if (f.group === 'priority') groups = PRIORITIES.map((s) => ({ key: 'pr' + s, label: priorityLabel(s), color: U.PRIORITY_COLOR[s], items: list.filter((x) => x.priority === s) }));
    else if (f.group === 'category') {
      groups = [...C.categories().map((c) => ({ key: 'ct' + c.id, label: c.name, color: safeColor(c.color), items: list.filter((x) => x.categoryId === c.id) })),
        { key: 'ct-none', label: t('No category'), color: '#9aa0a6', items: list.filter((x) => !C.categoryOf(x) || C.categoryOf(x).del) }];
    } else if (f.group === 'assignee') {
      const ids = [...new Set(list.flatMap((x) => (C.assigneeIds(x).length ? C.assigneeIds(x) : [''])))];
      groups = ids.map((id) => ({ key: 'as' + id, label: byId('members', id)?.name || t('Unassigned'), color: byId('teams', byId('members', id)?.teamId)?.color || '#6b7280', items: list.filter((x) => (id ? C.isAssigned(x, id) : !C.assigneeIds(x).length)) }))
        .sort((a, b) => a.label.localeCompare(b.label));
    } else {
      const ids = [...new Set(list.map((x) => x.projectId))];
      groups = ids.map((id) => ({ key: 'pj' + id, label: byId('projects', id)?.name || '?', color: byId('projects', id)?.color, items: list.filter((x) => x.projectId === id) }));
    }
    body.innerHTML = groupedList(groups.filter((g) => g.items.length), { showProject: f.group !== 'project' });
    bindTaskRows(body);
  }
  $$('[data-f]', main).forEach((el) => el.addEventListener(el.type === 'search' ? 'input' : 'change', () => {
    f[el.dataset.f] = el.value; remember();
    if (el.type === 'search') { clearTimeout(viewTasks.tm); viewTasks.tm = setTimeout(() => { render(); const s = $('[data-f=q]'); s?.focus(); if (s) s.selectionStart = s.value.length; }, 250); } else render();
  }));
  $$('#tView button', main).forEach((b) => b.addEventListener('click', () => { f.view = b.dataset.v; remember(); render(); }));
  $('#newTask', main)?.addEventListener('click', () => newTaskModal({ projectId: f.project }));
  bindRequests(main);
}

// =================================================================== TIME
function viewTime(main) {
  const wk = ui.timeWeek || C.startOfWeek(today());
  const who = ui.timeWho || S.me.id;
  const person0 = byId('members', who) || S.me;
  const days = [...Array(7)].map((_, i) => addDays(wk, i));
  const logs = rows('timelogs').filter((l) => l.memberId === person0.id && l.date >= days[0] && l.date <= days[6]);
  const keyOf = (l) => l.taskId || 'p:' + l.projectId;
  const lines = [...new Set(logs.map(keyOf))];
  const total = logs.reduce((s, l) => s + Number(l.hours || 0), 0);
  const dayTotal = (d) => logs.filter((l) => l.date === d).reduce((s, l) => s + Number(l.hours || 0), 0);
  const canEdit = (l) => C.canEditLog(l) || (l.memberId === S.me.id && l.createdAt && Date.now() - l.createdAt < 864e5);
  const viewable = C.isManager() ? activeMembers() : [S.me];
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Time tracking'))}</h1><div class="subtitle">${esc(t('Weekly timesheet'))}</div></div>
      <button class="btn primary" id="tLog">+ ${esc(t('Log time'))}</button></div>
    <div class="filters">
      <button class="btn icon" id="wPrev">←</button><b>${esc(fmtDate(days[0], true))} – ${esc(fmtDate(days[6], true))}</b><button class="btn icon" id="wNext">→</button><button class="btn sm" id="wNow">${esc(t('This week'))}</button>
      ${viewable.length > 1 ? `<select id="tWho">${options(viewable.map((m) => [m.id, m.name]), person0.id)}</select>` : ''}
    </div>
    <div class="card"><div class="card-head"><h2>${esc(person0.name)}</h2><span class="grow"></span><span class="kpi" style="padding:6px 12px;box-shadow:none"><span class="lbl">${esc(t('Total'))}</span><b style="font-size:18px">${fmtHours(total)} / ${person0.weeklyHours || 40}${esc(t('h'))}</b></span></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Task / project'))}</th>${days.map((d) => `<th class="right ${d === today() ? 'red' : ''}">${esc(fmtDay(d))}</th>`).join('')}<th class="right">${esc(t('Total'))}</th></tr></thead><tbody>
      ${lines.map((k) => {
    const sample = logs.find((l) => keyOf(l) === k);
    const tk = byId('tasks', sample.taskId), p = byId('projects', sample.projectId);
    const ls = logs.filter((l) => keyOf(l) === k);
    return `<tr><td><b>${esc(tk?.title || t('(Project-level work)'))}</b><div class="small muted">${esc(p?.name || '')}</div></td>${days.map((d) => { const h = ls.filter((l) => l.date === d).reduce((s, l) => s + Number(l.hours || 0), 0); return `<td class="right ${C.isWeekend(d) ? 'muted' : ''}">${h ? fmtHours(h) : '<span class="muted">·</span>'}</td>`; }).join('')}<td class="right"><b>${fmtHours(ls.reduce((s, l) => s + Number(l.hours || 0), 0))}</b></td></tr>`;
  }).join('') || `<tr><td colspan="9" class="empty">${esc(t('No time logged this week.'))}</td></tr>`}
      </tbody><tfoot><tr><th>${esc(t('Total'))}</th>${days.map((d) => `<th class="right">${fmtHours(dayTotal(d))}</th>`).join('')}<th class="right">${fmtHours(total)}</th></tr></tfoot></table></div></div>
    <div class="card"><h2>${esc(t('Entries'))}</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Date'))}</th><th>${esc(t('Project'))}</th><th>${esc(t('Task'))}</th><th>${esc(t('Hours'))}</th><th>${esc(t('Note'))}</th><th></th></tr></thead><tbody>
      ${logs.sort((a, b) => b.date.localeCompare(a.date)).map((l) => `<tr><td class="nowrap">${esc(fmtDate(l.date))}</td><td>${esc(byId('projects', l.projectId)?.name || '')}</td><td>${esc(byId('tasks', l.taskId)?.title || '-')}</td><td>${fmtHours(l.hours)}</td><td class="small">${esc(l.note || '')}${l.editedBy ? ` <span class="chip" title="${esc(byId('members', l.editedBy)?.name || '')}">${esc(t('edited'))}</span>` : ''}</td>
        <td class="nowrap right">${C.canEditLog(l) ? `<button class="btn sm" data-logedit="${esc(l.id)}">${esc(t('Edit'))}</button>` : ''}${canEdit(l) ? ` <button class="btn sm danger" data-dellog="${esc(l.id)}">✕</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="6" class="empty">-</td></tr>`}
    </tbody></table></div>
    ${!C.isManager() ? `<p class="small muted">${esc(t('You can remove your own entry within 24 hours. To fix older entries, ask your Supervisor.'))}</p>` : ''}</div>`;
  const go = (n) => { ui.timeWeek = addDays(wk, n); remember(); render(); };
  $('#wPrev', main).addEventListener('click', () => go(-7));
  $('#wNext', main).addEventListener('click', () => go(7));
  $('#wNow', main).addEventListener('click', () => { ui.timeWeek = null; remember(); render(); });
  $('#tWho', main)?.addEventListener('change', (e) => { ui.timeWho = e.target.value; remember(); render(); });
  $('#tLog', main).addEventListener('click', () => logTimeModal({ memberId: person0.id }));
  $$('[data-dellog]', main).forEach((b) => b.addEventListener('click', () => confirmBox(t('Delete this time entry?'), () => C.remove('timelogs', b.dataset.dellog))));
}

// =================================================================== WORKFORCE
function viewWorkforce(main, r) {
  const tab = r.a || 'directory';
  const pending = rows('timeoff').filter((x) => x.status === 'pending' && canReviewLeave(x)).length;
  const tabs = [['directory', t('Directory')], ['teams', t('Teams')], ['capacity', t('Capacity')], ['calendar', t('Shifts & leave calendar')], ['leave', t('Leave requests') + (pending ? ` (${pending})` : '')]];
  main.innerHTML = `<div class="page-head"><div class="grow"><h1>${esc(t('Workforce'))}</h1><div class="subtitle">${esc(t('{n} active people', { n: activeMembers().length }))}</div></div><div id="wfActions"></div></div>
    <div class="tabs">${tabs.map(([k, l]) => `<a href="#/workforce/${k}" class="${tab === k ? 'on' : ''}">${esc(l)}</a>`).join('')}</div><div id="wf"></div>`;
  const el = $('#wf', main), act = $('#wfActions', main);
  ({ directory: wfDirectory, teams: wfTeams, capacity: wfCapacity, calendar: wfCalendar, leave: wfLeave }[tab] || wfDirectory)(el, act);
}

function wfDirectory(el, act) {
  const f = ui.df || (ui.df = { team: '', role: '', q: '', inactive: false });
  const list = members().filter((m) => (f.inactive || m.active !== false) && (!f.team || (f.team === 'none' ? !m.teamId : m.teamId === f.team)) && (!f.role || m.role === f.role)
    && (!f.q || (m.name + ' ' + (m.skills || '') + ' ' + (m.title || '')).toLowerCase().includes(f.q.toLowerCase())));
  if (C.isManager()) act.innerHTML = `<button class="btn primary" id="addMember">+ ${esc(t('Add person'))}</button>`;
  el.innerHTML = `<div class="filters">
      <input type="search" data-f="q" placeholder="${esc(t('Search name or skill'))}" value="${esc(f.q)}">
      <select data-f="team">${options([['', t('All teams')], ['none', t('No team')], ...teams().map((x) => [x.id, x.name])], f.team)}</select>
      <select data-f="role">${options([['', t('All roles')], ['leader', roleLabel('leader')], ['supervisor', roleLabel('supervisor')], ['member', roleLabel('member')]], f.role)}</select>
      <label class="check"><input type="checkbox" data-f="inactive" ${f.inactive ? 'checked' : ''}> ${esc(t('Show inactive'))}</label></div>
    <div class="card" style="padding:0"><div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Name'))}</th><th>${esc(t('Role'))}</th><th>${esc(t('Team'))}</th><th>${esc(t('Skills'))}</th><th class="right">${esc(t('Hours/week'))}</th><th>${esc(t('Open tasks'))}</th><th>${esc(t('Login ID'))}</th><th></th></tr></thead><tbody>
    ${list.map((m) => {
    const open = tasks().filter((x) => { const pt = C.partOf(x, m.id); return pt && !C.partDone(pt); });
    return `<tr><td><span class="person">${avatar(m)}<span><b>${esc(m.name)}</b>${m.active === false ? ` <span class="chip">${esc(t('inactive'))}</span>` : ''}<br><span class="small muted">${esc(m.title || '')}</span></span></span></td>
      <td>${roleTag(m.role)}</td><td>${teamTag(m.teamId)}</td>
      <td style="max-width:260px">${(m.skills || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</td>
      <td class="right">${m.weeklyHours || 40}</td>
      <td>${open.length}${open.some(C.isOverdue) ? ` <span class="red small">(${open.filter(C.isOverdue).length} ${esc(t('overdue'))})</span>` : ''}</td>
      <td class="small">${m.uid ? esc(m.username) : `<span class="muted">${esc(t('no login'))}</span>`}</td>
      <td class="nowrap right">${C.canManageMember(m) && m.id !== S.me.id ? `<button class="btn sm" data-editm="${esc(m.id)}">${esc(t('Edit'))}</button>` : ''}</td></tr>`;
  }).join('') || `<tr><td colspan="8" class="empty">${esc(t('No people match.'))}</td></tr>`}
    </tbody></table></div></div>`;
  $$('[data-f]', el).forEach((i) => i.addEventListener(i.type === 'search' ? 'input' : 'change', () => {
    f[i.dataset.f] = i.type === 'checkbox' ? i.checked : i.value; remember();
    if (i.type === 'search') { clearTimeout(wfDirectory.tm); wfDirectory.tm = setTimeout(() => { render(); const s = $('[data-f=q]'); s?.focus(); if (s) s.selectionStart = s.value.length; }, 250); } else render();
  }));
  $('#addMember', act)?.addEventListener('click', () => memberModal());
  $$('[data-editm]', el).forEach((b) => b.addEventListener('click', () => memberModal(byId('members', b.dataset.editm))));
}

function memberModal(m) {
  const editing = !!m;
  const roles = C.isLeader() ? ['member', 'supervisor', 'leader'] : ['member'];
  const teamChoices = C.isLeader() ? teams() : teams().filter((x) => x.id === C.myTeam());
  modal({
    title: editing ? t('Edit person') : t('Add person'),
    body: `<div class="form-grid">
      <label class="field">${esc(t('Full name'))}<input type="text" name="name" value="${esc(m?.name || '')}" required></label>
      <label class="field">${esc(t('Job title'))}<input type="text" name="title" value="${esc(m?.title || '')}"></label>
      <label class="field">${esc(t('Role'))}<select name="role">${options(roles.map((x) => [x, roleLabel(x)]), m?.role || 'member')}</select></label>
      <label class="field">${esc(t('Team'))}<select name="teamId">${options(teamChoices.map((x) => [x.id, x.name]), m?.teamId || (C.isSup() ? C.myTeam() : ''), { empty: t('No team') })}</select></label>
      <label class="field">${esc(t('Weekly available hours'))}<input type="number" name="weeklyHours" min="0" max="80" value="${esc(m?.weeklyHours ?? 40)}"></label>
      <label class="field full">${esc(t('Skills (comma separated)'))}<input type="text" name="skills" value="${esc(m?.skills || '')}"></label>
      ${!editing || !m.uid ? `
      <div class="full"><h3 style="margin:8px 0 0">${esc(editing ? t('Create a login for this person') : t('Login'))}</h3></div>
      <label class="field">${esc(t('Login ID'))}<input type="text" name="username" autocapitalize="none" value="${esc(m?.username || '')}" ${editing ? '' : 'required'} placeholder="vd: lan.pham"></label>
      <label class="field">${esc(t('Temporary password'))}<input type="text" name="password" ${editing ? '' : 'required'} placeholder="${esc(t('at least 6 characters'))}"></label>
      <p class="full small muted" style="margin:0">${esc(t('Give the login ID and temporary password to the person. They can change the password under My account.'))}</p>` : `
      <div class="full"><h3 style="margin:8px 0 0">${esc(t('Login'))}: ${esc(m.username)}</h3></div>
      <label class="field">${esc(t('Set a new password'))}<input type="text" name="newpass" placeholder="${esc(t('leave empty to keep'))}"></label>`}
    </div>`,
    extraButtons: editing ? `${m.active !== false ? `<button type="button" class="btn danger" id="deact">${esc(t('Deactivate'))}</button>` : `<button type="button" class="btn" id="react">${esc(t('Reactivate'))}</button>`}${C.isLeader() ? `<button type="button" class="btn danger" id="delm">${esc(t('Remove'))}</button>` : ''}` : '',
    onOpen: (f) => {
      if (C.isSup()) f.role.disabled = true;
      $('#deact', f)?.addEventListener('click', () => confirmBox(t('Deactivate {name}? They can no longer sign in. Their history stays.', { name: m.name }), () => C.updateMember(m, { active: false }), t('Deactivate')));
      $('#react', f)?.addEventListener('click', async () => { await C.updateMember(m, { active: true }); U.closeModal(); });
      $('#delm', f)?.addEventListener('click', () => confirmBox(t('Remove {name}? Their sign-in is switched off and they disappear from lists. Past time logs stay.', { name: m.name }), async () => {
        await C.updateMember(m, { active: false, del: true });
        const b = C.batch(); rows('tasks').filter((x) => { const pt = C.partOf(x, m.id); return pt && !C.partDone(pt) && C.draftOk(x.projectId); }).forEach((x) => b.set('tasks', x.id, C.unassignChanges(x, m.id))); await b.commit();
      }, t('Remove')));
    },
    onSubmit: async (fd) => {
      if (!fd.name.trim()) throw new Error(t('Name is required.'));
      const fields = { name: fd.name.trim(), title: fd.title, role: C.isSup() ? 'member' : fd.role, teamId: fd.teamId || null, weeklyHours: Number(fd.weeklyHours) || 0, skills: fd.skills };
      if (C.isSup() && fields.teamId !== C.myTeam()) throw new Error(t('Supervisors can only add people to their own team.'));
      if (!editing) {
        if (String(fd.password).length < 6) throw new Error(t('Password must be at least 6 characters.'));
        await C.createMemberLogin({ ...fields, username: fd.username }, fd.password);
        toast(t('Person added. Login ID: {u}', { u: C.normUser(fd.username) }));
        return;
      }
      if (m.uid) {
        await C.updateMember(m, fields);
        if (fd.newpass) { await C.resetMemberPassword({ ...m, ...fields }, fd.newpass); toast(t('Password reset.')); } else toast(t('Saved.'));
      } else if (fd.username) {
        if (String(fd.password).length < 6) throw new Error(t('Password must be at least 6 characters.'));
        await C.createMemberLogin({ ...fields, username: fd.username }, fd.password, m.id);
        toast(t('Login created.'));
      } else { await C.save('members', m.id, fields); toast(t('Saved.')); }
    },
  });
}

function wfTeams(el, act) {
  if (C.isLeader()) act.innerHTML = `<button class="btn primary" id="addTeam">+ ${esc(t('New team'))}</button>`;
  const ts = teams();
  const card = (team, list) => `<div class="card"><div class="card-head">${team ? `<span class="tag solid" style="background:${esc(team.color)}">${esc(team.name)}</span>` : `<span class="tag" style="background:#eef0f3">${esc(t('No team'))}</span>`}<span class="muted">${list.length}</span><span class="grow"></span>
      ${team && C.isLeader() ? `<button class="btn sm" data-editteam="${esc(team.id)}">${esc(t('Edit'))}</button>` : ''}</div>
      ${team?.description ? `<p class="small muted" style="margin-top:0">${esc(team.description)}</p>` : ''}
      ${list.map((m) => `<div class="due-item" style="cursor:default">${avatar(m)}<div class="body"><div class="t">${esc(m.name)} ${m.role !== 'member' ? roleTag(m.role) : ''}</div><div class="s">${esc(m.title || '')}</div></div>
        ${C.canManageMember(m) && m.id !== S.me.id ? `<select class="small" data-moveteam="${esc(m.id)}" style="width:auto;min-height:28px;padding:2px 6px">${options((C.isLeader() ? ts : ts.filter((x) => x.id === C.myTeam())).map((x) => [x.id, '→ ' + x.name]), m.teamId || '', { empty: t('No team') })}</select>` : ''}</div>`).join('') || `<div class="muted small">${esc(t('Nobody yet.'))}</div>`}
    </div>`;
  const act0 = activeMembers();
  el.innerHTML = `<p class="muted">${esc(C.isLeader() ? t('Move people between teams with the drop-down next to each name.') : C.isSup() ? t('You can pull people with no team into your team, or release members of your team.') : t('Teams and their members.'))}</p>
    <div class="grid g3">${ts.map((x) => card(x, act0.filter((m) => m.teamId === x.id))).join('')}${card(null, act0.filter((m) => !m.teamId || !byId('teams', m.teamId)))}</div>`;
  $$('[data-moveteam]', el).forEach((s) => s.addEventListener('change', async () => {
    const m = byId('members', s.dataset.moveteam);
    try { await C.updateMember(m, { teamId: s.value || null }); toast(t('Saved.')); } catch (e) { toast(errMsg(e), true); render(); }
  }));
  const teamModal = (team) => modal({
    title: team ? t('Edit team') : t('New team'),
    body: `<div class="form-grid"><label class="field">${esc(t('Team name'))}<input type="text" name="name" value="${esc(team?.name || '')}" required></label>
      <label class="field">${esc(t('Color'))}<select name="color">${options(PALETTE.map((c, i) => [c, ['Blue', 'Orange', 'Aqua', 'Yellow', 'Pink', 'Green', 'Violet', 'Red'].map(t)[i]]), team?.color || PALETTE[ts.length % 8])}</select></label>
      <label class="field full">${esc(t('Description'))}<input type="text" name="description" value="${esc(team?.description || '')}"></label></div>`,
    extraButtons: team ? `<button type="button" class="btn danger" id="delTeam">${esc(t('Delete team'))}</button>` : '',
    onOpen: (f) => $('#delTeam', f)?.addEventListener('click', () => confirmBox(t('Delete this team? Its people move to "No team".'), async () => {
      for (const m of members().filter((x) => x.teamId === team.id)) await C.updateMember(m, { teamId: null });
      await C.remove('teams', team.id);
    })),
    onSubmit: async (fd) => {
      if (!fd.name.trim()) throw new Error(t('Team name is required.'));
      await C.save('teams', team?.id || null, { name: fd.name.trim(), color: fd.color, description: fd.description });
    },
  });
  $('#addTeam', act)?.addEventListener('click', () => teamModal());
  $$('[data-editteam]', el).forEach((b) => b.addEventListener('click', () => teamModal(byId('teams', b.dataset.editteam))));
}

// one person's capacity in a date range: available hours (minus weekdays on leave), planned work, hours logged
function capOf(m, from, to) {
  const workDays = C.workdays(from, to);
  let offDays = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (!C.isWeekend(d) && C.offOn(m.id, d)) offDays++;
  const avail = Math.max(0, (m.weeklyHours ?? 40) * (workDays - offDays) / 5);
  const planned = C.plannedHours(m.id, from, to);
  const logged = rows('timelogs').filter((l) => l.memberId === m.id && l.date >= from && l.date <= to).reduce((s, l) => s + Number(l.hours || 0), 0);
  const util = avail ? planned / avail : planned > 0 ? 9 : 0;
  return { m, offDays, avail, planned, logged, util };
}
function capBar(util, tip) {
  const pct = Math.round(util * 100);
  return `<div class="cap-bar ${util > 1 ? 'over' : util < 0.5 ? 'low' : ''}" data-tip="${esc(tip)}"><i style="width:${Math.min(100, pct / 1.5)}%"></i><span class="tick" style="left:${100 / 1.5}%"></span></div>`;
}
function wfCapacity(el) {
  const monthMode = ui.capMode === 'month';
  const wk = monthMode ? C.startOfMonth(ui.capMonth || today()) : ui.capWeek || C.startOfWeek(today());
  const wkEnd = monthMode ? C.endOfMonth(wk) : addDays(wk, 6);
  const team = ui.capTeam ?? (C.isSup() ? C.myTeam() : '');
  const list = activeMembers().filter((m) => !team || m.teamId === team);
  const data = list.map((m) => {
    const open = tasks().filter((x) => { const pt = C.partOf(x, m.id); return pt && !C.partDone(pt); }).length;
    return { ...capOf(m, wk, wkEnd), open };
  }).sort((a, b) => b.util - a.util);
  const over = data.filter((d) => d.util > 1).length, idle = data.filter((d) => d.open === 0).length;
  const periodLabel = monthMode ? C.parse(wk).toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { month: 'long', year: 'numeric' }) : `${fmtDate(wk, true)} – ${fmtDate(wkEnd, true)}`;
  el.innerHTML = `<div class="filters"><div class="seg" id="cMode"><button data-m="week" class="${monthMode ? '' : 'on'}">${esc(t('Week'))}</button><button data-m="month" class="${monthMode ? 'on' : ''}">${esc(t('Month'))}</button></div>
    <button class="btn icon" id="cPrev">←</button><b style="min-width:150px;text-align:center">${esc(periodLabel)}</b><button class="btn icon" id="cNext">→</button><button class="btn sm" id="cNow">${esc(monthMode ? t('This month') : t('This week'))}</button>
    <select id="cTeam">${options(teams().map((x) => [x.id, x.name]), team, { empty: t('All teams') })}</select></div>
    <div class="stat-strip"><div class="kpi ${over ? 'alert' : ''}"><span class="lbl">${esc(t('Over-allocated'))}</span><span class="val">${over}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('With no open tasks'))}</span><span class="val">${idle}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Planned / available'))}</span><span class="val">${Math.round(data.reduce((s, d) => s + d.planned, 0))}/${Math.round(data.reduce((s, d) => s + d.avail, 0))}${esc(t('h'))}</span></div></div>
    <div class="card"><div class="legend" style="margin-bottom:8px"><span><span class="sw" style="background:#257de0"></span>${esc(t('Planned work'))}</span><span><span class="sw" style="background:#d92d2e"></span>${esc(t('Over 100% of available hours'))}</span><span><span class="sw" style="background:#111418;width:3px"></span>${esc(t('100% line'))}</span></div>
    ${data.map((d) => {
    const pct = Math.round(d.util * 100);
    const cls = d.util > 1 ? 'over' : d.util < 0.5 ? 'low' : '';
    const flagTxt = d.util > 1 ? `<span class="cap-flag red">⚠ ${esc(t('Over-allocated'))}</span>` : d.open === 0 ? `<span class="cap-flag muted">${esc(t('No open tasks'))}</span>` : d.util < 0.5 ? `<span class="cap-flag" style="color:#1757ac">${esc(t('Has capacity'))}</span>` : `<span class="cap-flag green">${esc(t('OK'))}</span>`;
    return `<div class="cap-row"><span class="person">${avatar(d.m)}<span><b>${esc(d.m.name)}</b><br><span class="small muted">${esc(byId('teams', d.m.teamId)?.name || t('No team'))}${d.offDays ? ` · 🌴 ${d.offDays} ${esc(t('days off'))}` : ''}</span></span></span>
      <div class="cap-bar ${cls}" data-tip="${esc(`<b>${esc(d.m.name)}</b><br>${esc(t('Planned'))}: ${fmtHours(d.planned)}<br>${esc(t('Available'))}: ${fmtHours(d.avail)}<br>${esc(t('Logged'))}: ${fmtHours(d.logged)}`)}"><i style="width:${Math.min(100, pct / 1.5)}%"></i><span class="tick" style="left:${100 / 1.5}%"></span></div>
      <span class="small"><b>${pct}%</b> · ${fmtHours(d.planned)} / ${fmtHours(d.avail)}<br><span class="muted">${esc(t('Logged'))} ${fmtHours(d.logged)}</span></span>${flagTxt}</div>`;
  }).join('') || `<div class="empty">${esc(t('No people match.'))}</div>`}
    <p class="small muted">${esc(t('Planned = remaining estimate of each open task, spread evenly over its working days. Approved leave lowers available hours. The bar scale goes to 150%.'))}</p></div>`;
  const go = (v) => { if (monthMode) ui.capMonth = v; else ui.capWeek = v; remember(); render(); };
  $('#cPrev', el).addEventListener('click', () => go(monthMode ? C.addMonths(wk, -1) : addDays(wk, -7)));
  $('#cNext', el).addEventListener('click', () => go(monthMode ? C.addMonths(wk, 1) : addDays(wk, 7)));
  $$('#cMode button', el).forEach((b) => b.addEventListener('click', () => { ui.capMode = b.dataset.m; remember(); render(); }));
  $('#cNow', el).addEventListener('click', () => go(null));
  $('#cTeam', el).addEventListener('change', (e) => { ui.capTeam = e.target.value; remember(); render(); });
}

function wfCalendar(el, act) {
  const start = ui.calStart || C.startOfWeek(today());
  const days = [...Array(14)].map((_, i) => addDays(start, i));
  const team = ui.calTeam ?? (C.isSup() ? C.myTeam() : '');
  const list = activeMembers().filter((m) => !team || m.teamId === team);
  const canShift = C.isLeader() || (C.isSup() && C.myTeam());
  if (canShift) act.innerHTML = `<button class="btn primary" id="addShift">+ ${esc(t('Add shifts'))}</button>`;
  const td = today();
  const shiftsBy = {};
  rows('shifts').forEach((s) => { if (s.date >= days[0] && s.date <= days[13]) (shiftsBy[s.memberId + s.date] ||= []).push(s); });
  const leaveIn = rows('timeoff').filter((r) => r.status !== 'rejected' && r.end >= days[0] && r.start <= days[13]);
  el.innerHTML = `<div class="filters"><button class="btn icon" id="kPrev">←</button><b>${esc(fmtDate(days[0], true))} – ${esc(fmtDate(days[13], true))}</b><button class="btn icon" id="kNext">→</button><button class="btn sm" id="kNow">${esc(t('Today'))}</button>
    <select id="kTeam">${options(teams().map((x) => [x.id, x.name]), team, { empty: t('All teams') })}</select>
    <span class="legend"><span><span class="sw" style="background:#e6f0fc"></span>${esc(t('Shift'))}</span><span><span class="sw" style="background:#fde8d9"></span>${esc(t('Leave (approved)'))}</span><span><span class="sw" style="background:#fff4d6;border:1px dashed #e2b443"></span>${esc(t('Leave (pending)'))}</span></span></div>
    <div class="cal"><table><thead><tr><th style="text-align:left">${esc(t('Person'))}</th>${days.map((d) => `<th class="${d === td ? 'today' : C.isWeekend(d) ? 'we' : ''}">${esc(fmtDay(d))}</th>`).join('')}</tr></thead><tbody>
    ${list.map((m) => `<tr><td class="name">${person(m.id)}</td>${days.map((d) => {
    const lv = leaveIn.find((r) => r.memberId === m.id && r.start <= d && r.end >= d);
    const sh = shiftsBy[m.id + d] || [];
    const mgr = C.canManageTeam(m.teamId);
    return `<td class="${d === td ? 'today' : C.isWeekend(d) ? 'we' : ''}">${lv ? `<span class="off ${lv.status === 'pending' ? 'pending' : ''}" title="${esc(leaveLabel(lv.type))}">🌴 ${esc(leaveLabel(lv.type))}</span>` : ''}
      ${sh.map((s) => `<span class="shift ${mgr ? 'mgr' : ''}" ${mgr ? `data-shift="${esc(s.id)}"` : ''} title="${esc(s.note || '')}">${esc(s.start)}–${esc(s.end)}</span>`).join('')}</td>`;
  }).join('')}</tr>`).join('')}
    </tbody></table></div>${canShift ? `<p class="small muted">${esc(t('Click a shift to delete it.'))}</p>` : ''}`;
  const go = (v) => { ui.calStart = v; remember(); render(); };
  $('#kPrev', el).addEventListener('click', () => go(addDays(start, -7)));
  $('#kNext', el).addEventListener('click', () => go(addDays(start, 7)));
  $('#kNow', el).addEventListener('click', () => go(null));
  $('#kTeam', el).addEventListener('change', (e) => { ui.calTeam = e.target.value; remember(); render(); });
  $$('[data-shift]', el).forEach((s) => s.addEventListener('click', () => {
    const sh = byId('shifts', s.dataset.shift);
    confirmBox(t('Delete the shift of {name} on {d}?', { name: byId('members', sh.memberId)?.name || '', d: fmtDate(sh.date) }), () => C.remove('shifts', sh.id));
  }));
  $('#addShift', act)?.addEventListener('click', () => {
    const people = activeMembers().filter((m) => C.canManageTeam(m.teamId));
    modal({
      title: t('Add shifts'), wide: true,
      body: `<div class="form-grid">
        <label class="field">${esc(t('First day'))}<input type="date" name="date" value="${today()}"></label>
        <label class="field">${esc(t('Repeat for (days)'))}<input type="number" name="days" min="1" max="31" value="5"></label>
        <label class="field">${esc(t('Start time'))}<input type="time" name="start" value="08:00"></label>
        <label class="field">${esc(t('End time'))}<input type="time" name="end" value="17:00"></label>
        <label class="check full"><input type="checkbox" name="skipWe" checked> ${esc(t('Skip Saturdays and Sundays'))}</label>
        <label class="field full">${esc(t('Note'))}<input type="text" name="note"></label>
        <div class="full"><b class="small">${esc(t('People'))}</b><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px;margin-top:6px">
        ${people.map((m) => `<label class="check"><input type="checkbox" data-multi="1" name="who" value="${esc(m.id)}"> ${esc(m.name)}</label>`).join('')}</div></div></div>`,
      onSubmit: async (fd) => {
        const who = fd['who[]'] || [];
        if (!who.length) throw new Error(t('Choose at least one person.'));
        if (fd.end <= fd.start) throw new Error(t('End time must be after start time.'));
        const b = C.batch(); let n = 0;
        for (let i = 0; i < Math.min(31, Number(fd.days) || 1); i++) {
          const d = addDays(fd.date, i);
          if (fd.skipWe && C.isWeekend(d)) continue;
          who.forEach((id) => { const m = byId('members', id); b.set('shifts', null, { memberId: id, teamId: m.teamId || null, date: d, start: fd.start, end: fd.end, note: fd.note || '' }); n++; });
        }
        if (n > 450) throw new Error(t('Too many shifts at once. Choose fewer days or people.'));
        await b.commit();
        toast(t('{n} shifts added.', { n }));
      },
    });
  });
}

function canReviewLeave(r) {
  const m = byId('members', r.memberId);
  if (!m) return false;
  if (C.isLeader()) return true;
  return C.isSup() && r.memberId !== S.me.id && C.myTeam() && r.teamId === C.myTeam();
}
function leaveStatusTag(s) {
  const cls = { pending: 'st-on_hold', approved: 'st-completed', rejected: 'st-at_risk' }[s];
  return `<span class="tag ${cls}">${esc(t({ pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }[s]))}</span>`;
}
function wfLeave(el, act) {
  act.innerHTML = `<button class="btn primary" id="reqLeave">+ ${esc(t('Request time off'))}</button>`;
  const all = rows('timeoff').sort((a, b) => b.start.localeCompare(a.start));
  const pending = all.filter((r) => r.status === 'pending' && canReviewLeave(r));
  const mine = all.filter((r) => r.memberId === S.me.id);
  const others = C.isManager() ? all.filter((r) => r.memberId !== S.me.id && (C.isLeader() || r.teamId === C.myTeam())) : [];
  const n = (r) => C.workdays(r.start, r.end);
  const row = (r, actions) => `<tr><td>${person(r.memberId)}</td><td>${esc(leaveLabel(r.type))}</td><td class="nowrap">${esc(fmtDate(r.start, true))} → ${esc(fmtDate(r.end, true))}</td><td>${n(r)}</td><td class="small">${esc(r.reason || '')}</td><td>${leaveStatusTag(r.status)}${r.reviewedBy ? `<div class="small muted">${esc(byId('members', r.reviewedBy)?.name || '')}</div>` : ''}</td><td class="nowrap right">${actions(r)}</td></tr>`;
  const head = `<thead><tr><th>${esc(t('Person'))}</th><th>${esc(t('Type'))}</th><th>${esc(t('Dates'))}</th><th>${esc(t('Work days'))}</th><th>${esc(t('Reason'))}</th><th>${esc(t('Status'))}</th><th></th></tr></thead>`;
  el.innerHTML = `
    ${C.isManager() ? `<div class="card"><div class="card-head"><h2>${esc(t('Waiting for your approval'))}</h2><span class="count-badge ${pending.length ? 'red' : ''}">${pending.length}</span></div>
      <div class="table-wrap"><table class="tbl">${head}<tbody>${pending.map((r) => row(r, () => `<button class="btn sm" data-lv="approved" data-id="${esc(r.id)}">✓ ${esc(t('Approve'))}</button> <button class="btn sm danger" data-lv="rejected" data-id="${esc(r.id)}">✕ ${esc(t('Reject'))}</button>`)).join('') || `<tr><td colspan="7" class="empty">${esc(t('Nothing to review.'))}</td></tr>`}</tbody></table></div></div>` : ''}
    <div class="card"><h2>${esc(t('My requests'))}</h2><div class="table-wrap"><table class="tbl">${head}<tbody>${mine.map((r) => row(r, () => (r.status === 'pending' ? `<button class="btn sm" data-cancel="${esc(r.id)}">${esc(t('Cancel'))}</button>` : ''))).join('') || `<tr><td colspan="7" class="empty">${esc(t('No requests yet.'))}</td></tr>`}</tbody></table></div></div>
    ${C.isManager() ? `<div class="card"><h2>${esc(t('History'))}</h2><div class="table-wrap"><table class="tbl">${head}<tbody>${others.filter((r) => r.status !== 'pending').slice(0, 60).map((r) => row(r, () => (canReviewLeave(r) ? `<button class="btn sm" data-lv="${r.status === 'approved' ? 'rejected' : 'approved'}" data-id="${esc(r.id)}">${esc(r.status === 'approved' ? t('Reject') : t('Approve'))}</button>` : ''))).join('') || `<tr><td colspan="7" class="empty">-</td></tr>`}</tbody></table></div></div>` : ''}`;
  $$('[data-lv]', el).forEach((b) => b.addEventListener('click', async () => {
    try { await C.save('timeoff', b.dataset.id, { status: b.dataset.lv, reviewedBy: S.me.id }); toast(t('Saved.')); } catch (e) { toast(errMsg(e), true); }
  }));
  $$('[data-cancel]', el).forEach((b) => b.addEventListener('click', () => confirmBox(t('Cancel this request?'), () => C.remove('timeoff', b.dataset.cancel), t('Cancel request'))));
  $('#reqLeave', act).addEventListener('click', () => modal({
    title: t('Request time off'),
    body: `<div class="form-grid">
      <label class="field">${esc(t('Type'))}<select name="type">${options(['vacation', 'sick', 'personal', 'other'].map((x) => [x, leaveLabel(x)]), 'vacation')}</select></label><span></span>
      <label class="field">${esc(t('From'))}<input type="date" name="start" value="${today()}" required></label>
      <label class="field">${esc(t('To'))}<input type="date" name="end" value="${today()}" required></label>
      <label class="field full">${esc(t('Reason'))}<input type="text" name="reason"></label></div>`,
    submit: t('Send request'),
    onSubmit: async (fd) => {
      if (!fd.start || !fd.end || fd.end < fd.start) throw new Error(t('End date cannot be before start date.'));
      await C.save('timeoff', null, { memberId: S.me.id, teamId: S.me.teamId || null, type: fd.type, start: fd.start, end: fd.end, reason: fd.reason, status: 'pending', createdAt: Date.now() });
      toast(t('Request sent.'));
    },
  }));
}

// =================================================================== DASHBOARD
const DASH_CATS = [
  ['ontime', 'Done on time', '#0a8a2a'],
  ['late', 'Done late', '#f2a600'],
  ['progress', 'In progress', '#257de0'],
  ['todo', 'Not started', '#a2a8b3'],
  ['overdue', 'Overdue', '#d92d2e'],
];
// one person's share of a task, for the per-person chart
function partCat(tk, pt) {
  if (C.partDone(pt)) return C.partLate(tk, pt) ? 'late' : 'ontime';
  if (C.partOverdue(tk, pt)) return 'overdue';
  return pt.status === 'todo' ? 'todo' : 'progress';
}
// who missed the deadline on a task (people whose own part is late or still open past due)
function missedPeople(tk) {
  const ps = C.partsOf(tk).filter((pt) => C.partOverdue(tk, pt) || C.partLate(tk, pt));
  return (ps.length ? ps : C.partsOf(tk)).map((pt) => pt.id);
}
function dashCat(tk) {
  if (C.isDone(tk)) return C.finishedLate(tk) ? 'late' : 'ontime';
  if (C.isOverdue(tk)) return 'overdue';
  return tk.status === 'todo' ? 'todo' : 'progress';
}
function periodRange(kind, anchor) {
  const d = C.parse(anchor);
  if (kind === 'week') {
    const s = C.startOfWeek(anchor), e = addDays(s, 6);
    // ISO week number: the week that holds Thursday decides the year
    const th = C.parse(addDays(s, 3)), jan1 = new Date(th.getFullYear(), 0, 1);
    const wn = Math.floor(Math.round((th - jan1) / 864e5) / 7) + 1;
    return [s, e, `${t('Week')} ${wn} · ${fmtDate(s)} – ${fmtDate(e)}`];
  }
  if (kind === 'year') return [`${d.getFullYear()}-01-01`, `${d.getFullYear()}-12-31`, String(d.getFullYear())];
  if (kind === 'quarter') {
    const q = Math.floor(d.getMonth() / 3);
    const s = C.ymd(new Date(d.getFullYear(), q * 3, 1));
    return [s, C.ymd(new Date(d.getFullYear(), q * 3 + 3, 0)), `Q${q + 1} ${d.getFullYear()}`];
  }
  return [C.startOfMonth(anchor), C.endOfMonth(anchor), d.toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { month: 'long', year: 'numeric' })];
}
function viewDashboard(main) {
  const kind = ui.dKind || 'month';
  const anchor = ui.dAnchor || today();
  // a Member sees only their own team (or only themselves when they have no team); hidden in the page only, like other team views
  const memberView = !C.isManager();
  const team = memberView ? C.myTeam() || '' : ui.dTeam ?? (C.isSup() ? C.myTeam() || '' : '');
  const proj = ui.dProj || '';
  const [from, to, label] = periodRange(kind, anchor);
  // person slice: everything below counts only this person's own part of each task
  const memChoices = activeMembers().filter((m) => (memberView && !team ? m.id === S.me.id : !team || m.teamId === team)).sort((a, b) => a.name.localeCompare(b.name));
  if (ui.dMem && !memChoices.some((m) => m.id === ui.dMem)) ui.dMem = '';
  const mem = memberView && !team ? S.me.id : ui.dMem || '';
  const canSee = (id) => !memberView || id === S.me.id || (!!team && byId('members', id)?.teamId === team);
  const memRec = mem ? byId('members', mem) : null;
  const catOf = (tk) => (mem ? partCat(tk, C.partOf(tk, mem)) : dashCat(tk));
  const inTeam = (tk) => !team || tk.teamId === team || C.assigneeIds(tk).some((id) => byId('members', id)?.teamId === team);
  const scoped = tasks().filter((tk) => tk.dueDate && tk.dueDate >= from && tk.dueDate <= to && (mem ? C.partOf(tk, mem) : inTeam(tk)) && (!proj || tk.projectId === proj));
  const counts = Object.fromEntries(DASH_CATS.map(([k]) => [k, 0]));
  scoped.forEach((tk) => { counts[catOf(tk)]++; });
  const isMissed = (tk) => ['overdue', 'late'].includes(catOf(tk));
  const lateDays = (tk) => {
    if (!mem) return C.daysLate(tk);
    const pt = C.partOf(tk, mem);
    return C.partOverdue(tk, pt) ? C.diffDays(tk.dueDate, today()) : C.partLate(tk, pt) ? C.diffDays(tk.dueDate, pt.completedAt) : 0;
  };
  const missed = scoped.filter(mem ? isMissed : C.missedDeadline).sort((a, b) => lateDays(b) - lateDays(a));
  const unassignedTasks = scoped.filter((tk) => !C.assigneeIds(tk).length && !C.isDone(tk));
  const people = mem ? [memRec] : activeMembers().filter((m) => m.role !== 'leader' && (!team || m.teamId === team));
  const idlePeople = people.filter((m) => !tasks().some((tk) => { const pt = C.partOf(tk, m.id); return pt && !C.partDone(pt); }));
  const noPeriodWork = people.filter((m) => !scoped.some((tk) => C.isAssigned(tk, m.id)));
  const done = counts.ontime + counts.late;
  const onTimeRate = done ? Math.round((counts.ontime / done) * 100) : null;
  const periodLogs = rows('timelogs').filter((l) => l.date >= from && l.date <= to && (mem ? l.memberId === mem : !team || l.teamId === team) && (!proj || l.projectId === proj));
  const hours = periodLogs.reduce((s, l) => s + Number(l.hours || 0), 0);
  // per person
  const perPerson = people.map((m) => {
    const c = Object.fromEntries(DASH_CATS.map(([k]) => [k, 0]));
    scoped.forEach((tk) => { const pt = C.partOf(tk, m.id); if (pt) c[partCat(tk, pt)]++; });
    return { m, c, total: Object.values(c).reduce((a, b) => a + b, 0) };
  }).filter((x) => x.total).sort((a, b) => b.total - a.total);
  const maxP = Math.max(1, ...perPerson.map((x) => x.total));
  // per project
  const projIds = [...new Set(scoped.map((x) => x.projectId))];
  const perProj = projIds.map((id) => {
    const c = Object.fromEntries(DASH_CATS.map(([k]) => [k, 0]));
    scoped.filter((tk) => tk.projectId === id).forEach((tk) => c[catOf(tk)]++);
    return { p: byId('projects', id), c, total: Object.values(c).reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.total - a.total);
  const maxJ = Math.max(1, ...perProj.map((x) => x.total));
  const stackBar = (c, total, max, name, key) => `<div class="stack" style="width:${(total / max) * 100}%">${DASH_CATS.filter(([k]) => c[k]).map(([k, l, col]) => `<i class="click" data-seg="${esc(key + '|' + k)}" style="flex:${c[k]};background:${col}" data-tip="${esc(`<b>${esc(name)}</b><br>${esc(t(l))}: ${c[k]}`)}"></i>`).join('')}</div>`;
  const openWork = mem ? tasks().filter((tk) => { const pt = C.partOf(tk, mem); return pt && !C.partDone(pt) && (!proj || tk.projectId === proj); }).sort(sortTasks) : [];
  const openHours = openWork.reduce((sum, tk) => sum + Number(C.partOf(tk, mem).hours || 0), 0);
  const allocHours = scoped.reduce((sum, tk) => sum + Number(C.partOf(tk, mem)?.hours || 0), 0);
  const hoursByProj = {};
  periodLogs.forEach((l) => { hoursByProj[l.projectId || ''] = (hoursByProj[l.projectId || ''] || 0) + Number(l.hours || 0); });
  const hpList = Object.entries(hoursByProj).sort((a, b) => b[1] - a[1]);
  const maxH = Math.max(1, ...hpList.map((x) => x[1]));
  // capacity over the dashboard period, by team and by person
  // Planned work only exists from today on, so past days count hours logged instead:
  // load = logged (from..yesterday) + planned (today..to), against available hours over the whole period.
  const td = today();
  const dashCap = (m) => {
    const all = capOf(m, from, to);
    const planned = to < td ? 0 : from >= td ? all.planned : capOf(m, td, to).planned;
    const pastLogged = to < td ? all.logged : from >= td ? 0 : rows('timelogs').filter((l) => l.memberId === m.id && l.date >= from && l.date < td).reduce((a, l) => a + Number(l.hours || 0), 0);
    const load = planned + pastLogged;
    return { ...all, planned, load, util: all.avail ? load / all.avail : load > 0 ? 9 : 0 };
  };
  const capPeople = mem ? [memRec] : activeMembers().filter((m) => !team || m.teamId === team);
  const capData = capPeople.map(dashCap).sort((a, b) => b.util - a.util);
  const capTeams = teams().filter((tm) => (mem ? tm.id === memRec.teamId : !team || tm.id === team)).map((tm) => {
    const ds = activeMembers().filter((m) => m.teamId === tm.id).map(dashCap);
    const sum = (k) => ds.reduce((a, d) => a + d[k], 0);
    const avail = sum('avail'), load = sum('load');
    return { tm, n: ds.length, avail, load, planned: sum('planned'), logged: sum('logged'), over: ds.filter((d) => d.util > 1).length, util: avail ? load / avail : load > 0 ? 9 : 0 };
  }).filter((x) => x.n).sort((a, b) => b.util - a.util);
  const capTip = (name, d) => `<b>${esc(name)}</b><br>${esc(t('Load'))}: ${fmtHours(d.load)}<br>${esc(t('Planned from today'))}: ${fmtHours(d.planned)}<br>${esc(t('Available'))}: ${fmtHours(d.avail)}<br>${esc(t('Logged'))}: ${fmtHours(d.logged)}`;
  const capNums = (d) => `<span class="small"><b class="${d.util > 1 ? 'red' : ''}">${Math.round(d.util * 100)}%</b> · ${fmtHours(d.load)} / ${fmtHours(d.avail)}<br><span class="muted">${esc(t('Logged'))} ${fmtHours(d.logged)}</span></span>`;
  const capCard = `<div class="card" style="margin-top:16px"><div class="card-head"><h2>${esc(t('Capacity'))}</h2><span class="small muted">${esc(label)}</span></div>
    <div class="legend" style="margin-bottom:8px"><span><span class="sw" style="background:#257de0"></span>${esc(t('Load'))}</span><span><span class="sw" style="background:#d92d2e"></span>${esc(t('Over 100% of available hours'))}</span><span><span class="sw" style="background:#111418;width:3px"></span>${esc(t('100% line'))}</span></div>
    <div class="grid g2 dash-cap">
      <div><h3 class="small muted" style="margin-bottom:6px">${esc(t('By team'))}</h3>
        ${capTeams.map((x) => `<div class="cap-row dcap"><span class="person link" data-capteam="${esc(x.tm.id)}"><span><b>${esc(x.tm.name)}</b><br><span class="small muted">${x.n} ${esc(t('people'))}${x.over ? ` · <span class="red">⚠ ${x.over} ${esc(t('over-allocated'))}</span>` : ''}</span></span></span>${capBar(x.util, capTip(x.tm.name, x))}${capNums(x)}</div>`).join('') || `<div class="muted small">-</div>`}</div>
      <div><h3 class="small muted" style="margin-bottom:6px">${esc(t('By person'))}</h3>
        ${capData.map((d) => `<div class="cap-row dcap"><span class="person link" data-dashmem="${esc(d.m.id)}">${avatar(d.m)}<span><b>${esc(d.m.name)}</b><br><span class="small muted">${esc(byId('teams', d.m.teamId)?.name || t('No team'))}${d.offDays ? ` · 🌴 ${d.offDays} ${esc(t('days off'))}` : ''}</span></span></span>${capBar(d.util, capTip(d.m.name, d))}${capNums(d)}</div>`).join('') || `<div class="muted small">-</div>`}</div>
    </div>
    <p class="small muted">${esc(t('Load = hours logged on days already past + planned work from today (remaining estimate of each open task, spread over its working days), against available hours for the whole period. Approved leave lowers available hours. The bar scale goes to 150%.'))}</p></div>`;
  const legend = `<div class="legend">${DASH_CATS.map(([k, l, col]) => `<span><span class="sw" style="background:${col}"></span>${esc(t(l))}</span>`).join('')}</div>`;

  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Dashboard'))}</h1><div class="subtitle">${esc(t('Tasks with a due date in the selected period'))}</div></div></div>
    <div class="filters">
      <div class="seg" id="dKind">${[['week', t('Week')], ['month', t('Month')], ['quarter', t('Quarter')], ['year', t('Year')]].map(([k, l]) => `<button data-k="${k}" class="${kind === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
      <button class="btn icon" id="dPrev">←</button><b style="min-width:120px;text-align:center">${esc(label)}</b><button class="btn icon" id="dNext">→</button><button class="btn sm" id="dNow">${esc(t('Current'))}</button>
      ${memberView ? (team ? `<span class="chip">${esc(byId('teams', team)?.name || '')}</span>` : '') : `<select id="dTeam">${options(teams().map((x) => [x.id, x.name]), team, { empty: t('All teams') })}</select>`}
      <select id="dProj">${options(projects().map((p) => [p.id, p.name]), proj, { empty: t('All projects') })}</select>
      ${memberView && !team ? '' : `<select id="dMem">${options(memChoices.map((m) => [m.id, m.name]), mem, { empty: memberView ? t('Whole team') : t('All people') })}</select>`}
    </div>
    ${memRec ? `<div class="dash-person">${avatar(memRec)}<div class="grow"><b>${esc(memRec.name)}</b><div class="small muted">${esc(roleLabel(memRec.role))} · ${esc(byId('teams', memRec.teamId)?.name || t('No team'))}</div></div>
      <span class="small muted">${esc(t('Counts only this person\'s own part of each task.'))}</span>${memberView && !team ? '' : `<button class="btn sm" id="dMemClear">✕ ${esc(memberView ? t('Whole team') : t('All people'))}</button>`}</div>` : ''}
    <div class="stat-strip">
      <div class="kpi click" data-kpi="all"><span class="lbl">${esc(t('Tasks due in period'))}</span><span class="val">${scoped.length}</span></div>
      <div class="kpi click" data-kpi="open"><span class="lbl"><span class="sw" style="background:#257de0"></span>${esc(t('In progress'))}</span><span class="val">${counts.progress}</span><span class="sub">${counts.todo} ${esc(t('not started'))}</span></div>
      <div class="kpi click" data-kpi="done"><span class="lbl"><span class="sw" style="background:#0a8a2a"></span>${esc(t('Completed'))}</span><span class="val">${done}</span><span class="sub">${onTimeRate === null ? '-' : esc(t('{n}% on time', { n: onTimeRate }))}</span></div>
      <div class="kpi click ${missed.length ? 'alert' : ''}" data-kpi="missed"><span class="lbl">⚠ ${esc(t('Missed deadline'))}</span><span class="val">${missed.length}</span><span class="sub">${counts.overdue} ${esc(t('still open'))} · ${counts.late} ${esc(t('finished late'))}</span></div>
      ${mem ? `<div class="kpi click" data-kpi="openwork"><span class="lbl">${esc(t('Open tasks now'))}</span><span class="val">${openWork.length}</span><span class="sub">${fmtHours(openHours)} ${esc(t('allocated'))}</span></div>
      <div class="kpi"><span class="lbl">${esc(t('Hours allocated in period'))}</span><span class="val">${fmtHours(allocHours)}</span></div>` : `<div class="kpi click" data-kpi="unassigned"><span class="lbl">${esc(t('Unassigned tasks'))}</span><span class="val">${unassignedTasks.length}</span></div>
      <div class="kpi click" data-kpi="idle"><span class="lbl">${esc(t('People with no open tasks'))}</span><span class="val">${idlePeople.length}</span><span class="sub">${esc(t('of {n}', { n: people.length }))}</span></div>`}
      <div class="kpi click" data-kpi="hours"><span class="lbl">${esc(t('Hours logged'))}</span><span class="val">${fmtHours(hours)}</span></div>
    </div>
    <div class="small muted" style="margin:-6px 0 12px">💡 ${esc(t('Click a card, a chart segment, a person or a project to see the details.'))}</div>
    <div class="grid g2">
      <div class="card"><div class="card-head"><h2>${esc(t('Task status'))}</h2></div>${donut(counts, scoped.length)}</div>
      ${mem ? `<div class="card"><div class="card-head"><h2>${esc(t('Open tasks now'))}</h2><span class="count-badge">${openWork.length}</span></div>
        <div class="due-list">${openWork.slice(0, 10).map((tk) => { const pt = C.partOf(tk, mem); return `<div class="due-item" data-task="${esc(tk.id)}">${statusIcon(pt.status)}<div class="body"><div class="t">${esc(tk.title)}</div><div class="s">${esc(byId('projects', tk.projectId)?.name || '')} · ${fmtHours(pt.hours)}</div></div><span class="d ${C.partOverdue(tk, pt) ? 'red' : ''}">${esc(fmtDate(tk.dueDate))}</span></div>`; }).join('') || `<span class="muted small">${esc(t('Nothing here.'))}</span>`}
        ${openWork.length > 10 ? `<button class="btn sm" data-kpi="openwork" style="margin-top:8px">${esc(t('Show all'))} (${openWork.length})</button>` : ''}</div></div>` : `<div class="card"><div class="card-head"><h2>${esc(t('Who is unassigned'))}</h2></div>
        <h3 class="small muted" style="margin-bottom:4px">${esc(t('People with no open tasks right now'))} (${idlePeople.length})</h3>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">${idlePeople.map((m) => `<span class="chip click" data-member="${esc(m.id)}" style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 3px">${avatar(m)}${esc(m.name)}</span>`).join('') || `<span class="muted small">${esc(t('Everyone has work.'))}</span>`}</div>
        <h3 class="small muted" style="margin-bottom:4px">${esc(t('People with no task due in this period'))} (${noPeriodWork.length})</h3>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">${noPeriodWork.map((m) => `<span class="chip click" data-member="${esc(m.id)}">${esc(m.name)}</span>`).join('') || `<span class="muted small">-</span>`}</div>
        <h3 class="small muted" style="margin-bottom:4px">${esc(t('Tasks without an assignee'))} (${unassignedTasks.length})</h3>
        <div class="due-list">${unassignedTasks.slice(0, 8).map((tk) => `<div class="due-item" data-task="${esc(tk.id)}">${statusIcon(tk.status)}<div class="body"><div class="t">${esc(tk.title)}</div><div class="s">${esc(byId('projects', tk.projectId)?.name || '')}</div></div><span class="d ${C.isOverdue(tk) ? 'red' : ''}">${esc(fmtDate(tk.dueDate))}</span></div>`).join('') || `<span class="muted small">-</span>`}</div>
      </div>`}
    </div>
    <div class="grid g2" style="margin-top:16px">
      ${mem ? `<div class="card"><div class="card-head"><h2>${esc(t('Hours logged by project'))}</h2><span class="count-badge">${fmtHours(hours)}</span></div><div style="margin-top:10px">
        ${hpList.map(([pid, h]) => `<div class="hbar-row"><span class="nm link" data-proj="${esc(pid)}">${esc(byId('projects', pid)?.name || '?')}</span><div class="stack" style="width:${(h / maxH) * 100}%"><i style="flex:1;background:#257de0"></i></div><span class="small right">${fmtHours(h)}</span></div>`).join('') || `<div class="muted">${esc(t('No hours logged in this period.'))}</div>`}</div></div>` : `<div class="card"><div class="card-head"><h2>${esc(t('Tasks by person'))}</h2></div>${legend}<div style="margin-top:10px">
        ${perPerson.map((x) => `<div class="hbar-row"><span class="nm link" data-member="${esc(x.m.id)}">${esc(x.m.name)}</span>${stackBar(x.c, x.total, maxP, x.m.name, 'm:' + x.m.id)}<span class="small right">${x.total} <button class="btn icon sm" data-dashmem="${esc(x.m.id)}" title="${esc(t('Dashboard for this person'))}">📊</button></span></div>`).join('') || `<div class="muted">-</div>`}</div></div>`}
      <div class="card"><div class="card-head"><h2>${esc(t('Tasks by project'))}</h2></div>${legend}<div style="margin-top:10px">
        ${perProj.map((x) => `<div class="hbar-row"><span class="nm link" data-proj="${esc(x.p?.id || '')}">${esc(x.p?.name || '?')}</span>${stackBar(x.c, x.total, maxJ, x.p?.name || '', 'p:' + (x.p?.id || ''))}<span class="small right">${x.total}</span></div>`).join('') || `<div class="muted">-</div>`}</div></div>
    </div>
    ${capCard}
    <div class="card" style="margin-top:16px"><div class="card-head"><h2 class="red">⚠ ${esc(t('Missed deadline: details'))}</h2><span class="count-badge red">${missed.length}</span></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Task'))}</th><th>${esc(t('Project'))}</th><th>${esc(t('Assignee'))}</th><th>${esc(t('Priority'))}</th><th>${esc(t('Due'))}</th><th>${esc(t('Status'))}</th><th class="right">${esc(t('Days late'))}</th><th>${esc(t('Effort'))}</th></tr></thead><tbody>
      ${missed.map((tk) => `<tr class="click" data-task="${esc(tk.id)}"><td><b>${esc(tk.title)}</b></td><td><span class="link" data-proj="${esc(tk.projectId)}">${projectTag(byId('projects', tk.projectId))}</span></td><td>${(mem ? [mem] : missedPeople(tk)).map((id) => (canSee(id) ? `<span class="link" data-member="${esc(id)}">${person(id)}</span>` : person(id))).join('<br>') || person(null)}</td><td>${flag(tk.priority)}</td><td class="red nowrap">${esc(fmtDate(tk.dueDate, true))}</td>
        <td>${(() => { const st = mem ? C.partOf(tk, mem) : tk; const fin = mem ? C.partDone(st) : C.isDone(tk); return fin ? `${esc(t('Finished'))} ${esc(fmtDate(st.completedAt))}` : `${statusIcon(st.status)} ${esc(statusLabel(st.status))}`; })()}</td><td class="right"><b class="red">${lateDays(tk)}</b></td><td>${effort(tk.effort)}</td></tr>`).join('') || `<tr><td colspan="8" class="empty">${esc(t('No missed deadlines in this period.'))} 🎉</td></tr>`}
      </tbody></table></div></div>`;
  const shift = (n) => {
    const d = C.parse(anchor);
    if (kind === 'week') { ui.dAnchor = addDays(C.startOfWeek(anchor), 7 * n); remember(); render(); return; }
    if (kind === 'year') d.setFullYear(d.getFullYear() + n); else d.setMonth(d.getMonth() + (kind === 'quarter' ? 3 * n : n), 1);
    ui.dAnchor = C.ymd(d); remember(); render();
  };
  $$('#dKind button', main).forEach((b) => b.addEventListener('click', () => { ui.dKind = b.dataset.k; remember(); render(); }));
  $('#dPrev', main).addEventListener('click', () => shift(-1));
  $('#dNext', main).addEventListener('click', () => shift(1));
  $('#dNow', main).addEventListener('click', () => { ui.dAnchor = null; remember(); render(); });
  $('#dTeam', main)?.addEventListener('change', (e) => { ui.dTeam = e.target.value; remember(); render(); });
  $('#dProj', main).addEventListener('change', (e) => { ui.dProj = e.target.value; remember(); render(); });
  $('#dMem', main)?.addEventListener('change', (e) => { ui.dMem = e.target.value; remember(); render(); });
  $('#dMemClear', main)?.addEventListener('click', () => { ui.dMem = ''; remember(); render(); });
  // drill-down: every card, chart segment, person and project opens what it counts
  const catLabel = (k) => t(DASH_CATS.find((x) => x[0] === k)[1]);
  const kpi = {
    all: () => drillTasks(t('Tasks due in period'), scoped),
    open: () => drillTasks(t('In progress') + ' / ' + t('not started'), scoped.filter((tk) => ['progress', 'todo'].includes(catOf(tk)))),
    done: () => drillTasks(t('Completed'), scoped.filter((tk) => ['ontime', 'late'].includes(catOf(tk)))),
    openwork: () => drillTasks(`${memRec?.name || ''} · ${t('Open tasks now')}`, openWork),
    missed: () => drillTasks(t('Missed deadline'), missed),
    unassigned: () => drillTasks(t('Unassigned tasks'), unassignedTasks),
    idle: () => drillPeople(t('People with no open tasks'), idlePeople),
    hours: () => { location.hash = '#/time'; },
  };
  $$('[data-kpi]', main).forEach((el) => el.addEventListener('click', () => kpi[el.dataset.kpi]()));
  $$('[data-cat]', main).forEach((el) => el.addEventListener('click', () => drillTasks(catLabel(el.dataset.cat), scoped.filter((tk) => catOf(tk) === el.dataset.cat))));
  $$('[data-seg]', main).forEach((el) => el.addEventListener('click', () => {
    const [key, k] = el.dataset.seg.split('|');
    const [kind2, id] = key.split(':');
    if (kind2 === 'm') drillTasks(`${memberName(id)} · ${catLabel(k)}`, scoped.filter((tk) => { const pt = C.partOf(tk, id); return pt && partCat(tk, pt) === k; }));
    else drillTasks(`${byId('projects', id)?.name || ''} · ${catLabel(k)}`, scoped.filter((tk) => tk.projectId === id && catOf(tk) === k));
  }));
  $$('[data-member]', main).forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); if (canSee(el.dataset.member)) drillMember(el.dataset.member, scoped, label); }));
  if (!memberView) $$('[data-capteam]', main).forEach((el) => el.addEventListener('click', () => { ui.dTeam = el.dataset.capteam; ui.dMem = ''; remember(); render(); }));
  $$('[data-dashmem]', main).forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); ui.dMem = el.dataset.dashmem; remember(); render(); }));
  $$('[data-proj]', main).forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); if (el.dataset.proj) location.hash = `#/projects/${el.dataset.proj}`; }));
  $$('[data-task]', main).forEach((r) => r.addEventListener('click', () => openTask(r.dataset.task)));
}
// a list of tasks in a popup; a click opens the task
function drillTasks(title, list) {
  const rowsHtml = [...list].sort(sortTasks).map((tk) => `<tr class="click" data-dtask="${esc(tk.id)}"><td>${statusIcon(tk.status)} <b>${esc(tk.title)}</b></td>
    <td><span class="link" data-dproj="${esc(tk.projectId)}">${projectTag(byId('projects', tk.projectId))}</span></td><td>${avatarStack(tk)}</td>
    <td class="nowrap ${C.isOverdue(tk) ? 'red' : ''}">${esc(fmtDate(tk.dueDate))}</td><td style="min-width:80px">${progress(C.isDone(tk) ? 100 : tk.progress)}</td></tr>`).join('');
  modal({
    title: `${title} (${list.length})`, wide: true,
    body: list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Task'))}</th><th>${esc(t('Project'))}</th><th>${esc(t('Assignee'))}</th><th>${esc(t('Due'))}</th><th>${esc(t('Progress'))}</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`
      : `<div class="muted">${esc(t('Nothing here.'))}</div>`,
    onOpen: (f) => {
      $$('[data-dproj]', f).forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); U.closeModal(); location.hash = `#/projects/${el.dataset.dproj}`; }));
      $$('[data-dtask]', f).forEach((el) => el.addEventListener('click', () => { U.closeModal(); openTask(el.dataset.dtask); }));
    },
  });
}
function drillPeople(title, people) {
  modal({
    title: `${title} (${people.length})`,
    body: `<div class="due-list">${people.map((m) => `<div class="due-item" data-dmem="${esc(m.id)}">${avatar(m)}<div class="body"><div class="t">${esc(m.name)}</div><div class="s">${esc(roleLabel(m.role))} · ${esc(byId('teams', m.teamId)?.name || t('No team'))}</div></div></div>`).join('') || `<div class="muted">${esc(t('Nothing here.'))}</div>`}</div>`,
    onOpen: (f) => $$('[data-dmem]', f).forEach((el) => el.addEventListener('click', () => drillMember(el.dataset.dmem, null))),
  });
}
// one person: their open work and their tasks due in the selected period
function drillMember(id, scoped, periodLabel) {
  const m = byId('members', id);
  if (!m) return;
  const open = tasks().filter((tk) => { const pt = C.partOf(tk, id); return pt && !C.partDone(pt); }).sort(sortTasks);
  const inPeriod = (scoped || []).filter((tk) => C.isAssigned(tk, id));
  const line = (tk) => { const pt = C.partOf(tk, id); return `<tr class="click" data-dtask="${esc(tk.id)}"><td>${statusIcon(pt.status)} <b>${esc(tk.title)}</b><div class="small muted">${esc(byId('projects', tk.projectId)?.name || '')}</div></td>
    <td class="nowrap">${fmtHours(pt.hours)}</td><td class="nowrap ${C.partOverdue(tk, pt) || C.partLate(tk, pt) ? 'red' : ''}">${esc(fmtDate(tk.dueDate))}</td><td style="min-width:80px">${progress(C.partDone(pt) ? 100 : pt.progress)}</td></tr>`; };
  const table = (list) => list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Task'))}</th><th>${esc(t('Allocated'))}</th><th>${esc(t('Due'))}</th><th>${esc(t('Progress'))}</th></tr></thead><tbody>${list.map(line).join('')}</tbody></table></div>` : `<div class="muted small">-</div>`;
  const wk = C.startOfWeek(today());
  const planned = C.plannedHours(id, wk, C.endOfWeek(today()));
  modal({
    title: m.name, wide: true,
    body: `<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">${avatar(m)}<div class="grow"><b>${esc(m.name)}</b> ${roleTag(m.role)} ${teamTag(m.teamId)}<div class="small muted">${esc(m.title || '')}${m.skills ? ' · ' + esc(m.skills) : ''}</div></div>
      <div class="small right">${esc(t('Planned this week'))}: <b>${fmtHours(planned)}</b> / ${m.weeklyHours ?? 40}h</div></div>
      <h3>${esc(t('Open tasks'))} (${open.length})</h3>${table(open)}
      ${scoped ? `<h3 style="margin-top:14px">${esc(t('Due in {p}', { p: periodLabel || '' }))} (${inPeriod.length})</h3>${table(inPeriod)}` : ''}`,
    extraButtons: `<button type="button" class="btn" id="dmAll">${esc(t('See all their tasks'))}</button>`,
    onOpen: (f) => {
      $$('[data-dtask]', f).forEach((el) => el.addEventListener('click', () => { U.closeModal(); openTask(el.dataset.dtask); }));
      $('#dmAll', f).addEventListener('click', () => {
        ui.tf = { ...(ui.tf || {}), who: id, status: '', due: '', project: '', priority: '', q: '', group: 'project', view: 'list' }; remember();
        U.closeModal(); location.hash = '#/tasks';
      });
    },
  });
}
function donut(counts, total) {
  const R = 70, r = 46, cx = 90, cy = 90;
  let a0 = -Math.PI / 2, paths = '';
  const gap = total > 1 ? 0.025 : 0;
  DASH_CATS.forEach(([k, l, col]) => {
    const v = counts[k];
    if (!v) return;
    const a1 = a0 + (v / total) * Math.PI * 2;
    const s = a0 + gap / 2, e = Math.max(s + 0.001, a1 - gap / 2);
    const large = e - s > Math.PI ? 1 : 0;
    const p = (ang, rad) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
    const d = v === total ? `M${cx - R},${cy}a${R},${R} 0 1,0 ${2 * R},0a${R},${R} 0 1,0 ${-2 * R},0M${cx - r},${cy}a${r},${r} 0 1,1 ${2 * r},0a${r},${r} 0 1,1 ${-2 * r},0`
      : `M${p(s, R)}A${R},${R} 0 ${large} 1 ${p(e, R)}L${p(e, r)}A${r},${r} 0 ${large} 0 ${p(s, r)}Z`;
    paths += `<path class="click" data-cat="${k}" d="${d}" fill="${col}" fill-rule="evenodd" data-tip="${esc(`${esc(t(l))}: ${v} (${Math.round((v / total) * 100)}%)`)}"/>`;
    a0 = a1;
  });
  if (!total) paths = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="#e8eaee" stroke-width="${R - r}"/>`;
  return `<div class="donut-wrap"><svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="${esc(t('Task status'))}">${paths}
    <text x="90" y="88" text-anchor="middle" font-size="28" font-weight="800" fill="#111418">${total}</text><text x="90" y="108" text-anchor="middle" font-size="12" fill="#6b7280">${esc(t('tasks'))}</text></svg>
    <div class="donut-legend">${DASH_CATS.map(([k, l, col]) => `<div class="it click" data-cat="${k}"><span class="sw" style="background:${col}"></span>${esc(t(l))}<b>${counts[k]}</b></div>`).join('')}</div></div>`;
}

// =================================================================== notices (pinned on My work) and notifications
function noticesCard() {
  const list = C.liveAnnouncements();
  if (!list.length) return '';
  return `<div class="notices">${list.map((a) => `<div class="notice" data-notice="${esc(a.id)}"><span class="pin">📌</span><div class="grow"><div class="nt">${esc(a.title)}</div>${a.body ? `<div class="nb">${esc(a.body)}</div>` : ''}
    <div class="small muted">${a.teamId ? teamTag(a.teamId) : `<span class="tag" style="background:#eef2ff">${esc(t('Whole company'))}</span>`} · ${esc(memberName(a.authorId))} · ${esc(fmtDate(C.ymd(new Date(a.createdAt || Date.now()))))}${a.expires ? ` · ${esc(t('until {d}', { d: fmtDate(a.expires) }))}` : ''}</div></div>
    ${a.authorId === S.me.id || C.isLeader() ? `<button class="btn ghost icon sm" data-unpin="${esc(a.id)}" title="${esc(t('Remove notice'))}">✕</button>` : ''}</div>`).join('')}</div>`;
}
function bindNotices(el) {
  $$('[data-unpin]', el).forEach((b) => b.addEventListener('click', () => confirmBox(t('Remove this notice?'), () => C.remove('announcements', b.dataset.unpin), t('Remove'))));
  $$('[data-ntf]', el).forEach((r) => r.addEventListener('click', () => {
    const n = C.notifications().find((x) => x.key === r.dataset.ntf);
    if (!n) return;
    if (n.task) openTask(n.task); else if (n.proj) location.hash = `#/projects/${n.proj}`; else if (n.report) location.hash = '#/reports'; else if (n.notice) $(`[data-notice="${n.notice}"]`)?.scrollIntoView({ behavior: 'smooth' });
  }));
  $('#ntfRead', el)?.addEventListener('click', async () => { try { await C.save('members', S.me.id, { notifSeenAt: Date.now() }); } catch (e) { toast(errMsg(e), true); } });
  $('#ntfMore', el)?.addEventListener('click', () => { ui.ntfAll = !ui.ntfAll; remember(); render(); });
}
function notificationsCard() {
  const list = C.notifications();
  const unread = list.filter((n) => n.unread).length;
  const shown = ui.ntfAll ? list : list.slice(0, 6);
  return `<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>🔔 ${esc(t('Notifications'))}</h2>${unread ? `<span class="count-badge red">${unread}</span>` : ''}<span class="grow"></span>
    ${unread ? `<button class="btn sm" id="ntfRead">${esc(t('Mark all as read'))}</button>` : ''}</div>
    <div class="due-list">${shown.map((n) => `<div class="due-item ntf ${n.unread ? 'unread' : ''}" data-ntf="${esc(n.key)}"><span class="ni">${n.icon}</span><div class="body"><div class="t ${n.red ? 'red' : ''}">${esc(n.text)}</div></div>
      <span class="d small muted">${esc(new Date(n.time).toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short' }))}</span>${n.unread ? '<span class="dot-new"></span>' : ''}</div>`).join('') || `<div class="muted small">${esc(t('No notifications. You are all caught up.'))}</div>`}</div>
    ${list.length > 6 ? `<button class="btn ghost sm" id="ntfMore" style="margin-top:6px">${esc(ui.ntfAll ? t('Show less') : t('Show all ({n})', { n: list.length }))}</button>` : ''}</div>`;
}
function noticeModal() {
  const teamsFor = C.isLeader() ? teams() : teams().filter((x) => x.id === C.myTeam());
  modal({
    title: t('Pin a notice'),
    body: `<div class="form-grid">
      <label class="field full">${esc(t('Title'))}<input type="text" name="title" required maxlength="120"></label>
      <label class="field full">${esc(t('Message'))}<textarea name="body" maxlength="2000"></textarea></label>
      <label class="field">${esc(t('Who sees it'))}<select name="teamId">${C.isLeader() ? `<option value="">${esc(t('Whole company'))}</option>` : ''}${options(teamsFor.map((x) => [x.id, x.name]), C.isLeader() ? '' : C.myTeam())}</select></label>
      <label class="field">${esc(t('Show until (optional)'))}<input type="date" name="expires" min="${today()}"></label></div>`,
    submit: t('Pin'),
    onSubmit: async (fd) => {
      if (!fd.title.trim()) throw new Error(t('Title is required.'));
      await C.save('announcements', null, { title: fd.title.trim(), body: fd.body || '', teamId: fd.teamId || null, expires: fd.expires || null, authorId: S.me.id, createdAt: Date.now() });
      toast(t('Notice pinned.'));
    },
  });
}

// =================================================================== WEEKLY REPORTS
function viewReports(main) {
  const td = today(), thisWeek = C.startOfWeek(td);
  const week = ui.rWeek || thisWeek;
  const mine = C.writesReports();
  const myR = byId('reports', C.reportId(S.me.id, thisWeek));
  const myPast = rows('reports').filter((r) => r.memberId === S.me.id && r.week !== thisWeek).sort((a, b) => b.week.localeCompare(a.week));
  // people whose reports this manager reads
  const people = C.isLeader() ? activeMembers().filter((m) => m.role !== 'leader')
    : C.isSup() ? activeMembers().filter((m) => m.role === 'member' && C.myTeam() && m.teamId === C.myTeam()) : [];
  const team = ui.rTeam || '';
  const shownPeople = people.filter((m) => !team || m.teamId === team);
  const wkLabel = (w) => `${fmtDate(w, true)} – ${fmtDate(addDays(w, 6), true)}`;
  const repRow = (m) => {
    const r = byId('reports', C.reportId(m.id, week));
    const ok = r && !r.del && (r.body || '').trim();
    return `<tr class="click" data-rep="${esc(m.id)}"><td>${person(m.id)}</td><td>${roleTag(m.role)}</td><td>${teamTag(m.teamId)}</td>
      <td>${ok ? `<span class="tag" style="background:#e3f6e8;color:#0a6b22">✓ ${esc(t('Submitted'))}</span>` : `<span class="tag" style="background:#fdecec;color:#b42323">${esc(t('Not yet'))}</span>`}</td>
      <td class="small muted">${ok ? esc((r.body || '').trim().split('\n')[0].slice(0, 90)) : ''}</td><td class="small">${ok && C.reportComments(r.id).length ? `💬 ${C.reportComments(r.id).length}` : ''}</td></tr>`;
  };
  const submitted = shownPeople.filter((m) => (byId('reports', C.reportId(m.id, week))?.body || '').trim()).length;
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Weekly reports'))}</h1><div class="subtitle">${esc(t('A short free-text report of your week. You can edit it until the week ends.'))}</div></div></div>
    ${mine ? `<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>${esc(t('My report this week'))}</h2><span class="muted small">${esc(wkLabel(thisWeek))}</span><span class="grow"></span><span class="small muted" id="rState">${myR?.body ? esc(t('Saved')) : ''}</span></div>
      <textarea id="rBody" class="report-box" placeholder="${esc(t('What did you finish this week? What is in progress? Any problems or help needed? Plans for next week?'))}">${esc(myR?.body || '')}</textarea>
      <div style="display:flex;gap:8px;margin-top:8px;align-items:center"><button class="btn primary" id="rSave">${esc(t('Save report'))}</button><span class="small muted">${esc(t('Locks at the end of Sunday {d}.', { d: fmtDate(addDays(thisWeek, 6)) }))}</span></div>
      ${myR ? reportComments(myR) : ''}</div>` : ''}
    ${people.length ? `<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>${esc(C.isLeader() ? t('Team reports') : t('My team\'s reports'))}</h2><span class="count-badge">${submitted}/${shownPeople.length}</span><span class="grow"></span>
        <button class="btn icon" id="rPrev">←</button><b style="min-width:160px;text-align:center">${esc(wkLabel(week))}</b><button class="btn icon" id="rNext" ${week >= thisWeek ? 'disabled' : ''}>→</button><button class="btn sm" id="rNow">${esc(t('This week'))}</button>
        ${C.isLeader() ? `<select id="rTeam">${options(teams().map((x) => [x.id, x.name]), team, { empty: t('All teams') })}</select>` : ''}</div>
      <div class="table-wrap"><table class="tbl"><tbody>${shownPeople.map(repRow).join('') || `<tr><td class="empty">${esc(t('No people match.'))}</td></tr>`}</tbody></table></div></div>` : ''}
    ${mine && myPast.length ? `<div class="card"><div class="card-head"><h2>${esc(t('My earlier reports'))}</h2></div>${myPast.map((r) => `<details class="rep-old"><summary><b>${esc(wkLabel(r.week))}</b>${C.reportComments(r.id).length ? ` · 💬 ${C.reportComments(r.id).length}` : ''}</summary><div class="notes-box">${esc(r.body || '-')}</div>${reportComments(r)}</details>`).join('')}</div>` : ''}`;
  $('#rSave', main)?.addEventListener('click', async () => {
    const body = $('#rBody', main).value;
    try {
      const id = C.reportId(S.me.id, thisWeek);
      if (byId('reports', id)) await C.save('reports', id, { body });
      else await C.save('reports', id, { memberId: S.me.id, teamId: C.myTeam(), role: S.me.role, week: thisWeek, body, lockAt: C.parse(addDays(thisWeek, 7)).getTime(), createdAt: Date.now() });
      toast(t('Report saved.'));
    } catch (e) { toast(errMsg(e), true); }
  });
  const go = (w) => { ui.rWeek = w; remember(); render(); };
  $('#rPrev', main)?.addEventListener('click', () => go(addDays(week, -7)));
  $('#rNext', main)?.addEventListener('click', () => go(addDays(week, 7)));
  $('#rNow', main)?.addEventListener('click', () => go(null));
  $('#rTeam', main)?.addEventListener('change', (e) => { ui.rTeam = e.target.value; remember(); render(); });
  $$('[data-rep]', main).forEach((r) => r.addEventListener('click', () => reportModal(r.dataset.rep, week)));
}
function reportComments(r) {
  const cs = C.reportComments(r.id);
  if (!cs.length) return '';
  return `<div style="margin-top:10px">${cs.map((c) => `<div class="comment">${avatar(byId('members', c.by))}<div class="b"><div class="who"><b>${esc(memberName(c.by))}</b> · ${esc(new Date(c.at || Date.now()).toLocaleString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }))}</div><div style="white-space:pre-wrap">${esc(c.body)}</div></div></div>`).join('')}</div>`;
}
function reportModal(memberId, week) {
  const m = byId('members', memberId);
  const id = C.reportId(memberId, week);
  const r = byId('reports', id);
  const has = r && (r.body || '').trim();
  modal({
    title: `${m?.name || ''} · ${fmtDate(week, true)} – ${fmtDate(addDays(week, 6), true)}`, wide: true,
    body: `${has ? `<div class="notes-box report-read">${esc(r.body)}</div>${reportComments(r)}
      <label class="field" style="margin-top:12px">${esc(t('Add a comment'))}<textarea name="cmt" placeholder="${esc(t('Feedback for {name}...', { name: m?.name || '' }))}"></textarea></label>`
      : `<div class="muted">${esc(t('{name} has not written a report for this week yet.', { name: m?.name || '' }))}</div>`}`,
    submit: t('Send comment'),
    onSubmit: has ? async (fd) => {
      if (!(fd.cmt || '').trim()) throw new Error(t('Write a comment first.'));
      await C.save('rcomments', null, { reportId: id, owner: r.memberId, teamId: r.teamId, role: r.role, by: S.me.id, body: fd.cmt.trim(), at: Date.now() });
      toast(t('Comment sent.'));
    } : undefined,
  });
}

// =================================================================== WHITEBOARD (one shared sticky-note board for everyone)
const NOTE_COLORS = { yellow: '#fff3a3', pink: '#ffd1e3', green: '#c9f2c7', blue: '#cfe7ff', orange: '#ffd8a8', purple: '#e3d5ff' };
function viewBoard(main) {
  const notes = rows('notes').sort((a, b) => (a.z || 0) - (b.z || 0));
  // notes from the former team boards can sit on the same spot: fan them out a little so none is hidden
  const placed = [];
  const at = (n) => {
    let x = Number(n.x) || 0, y = Number(n.y) || 0;
    while (placed.some((q) => Math.abs(q.x - x) < 0.02 && Math.abs(q.y - y) < 0.03)) { x = Math.min(x + 0.03, 0.85); y = Math.min(y + 0.05, 0.75); if (x >= 0.85 && y >= 0.75) break; }
    placed.push({ x, y });
    return { x, y };
  };
  // the author changes text and colour; the Leader and Supervisors can tidy up any note
  const canEdit = (n) => n.authorId === S.me.id || C.isManager();
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Whiteboard'))}</h1><div class="subtitle">${esc(t('A shared board for everyone: ideas, reminders, things to share. Drag a note to move it.'))}</div></div>
      <button class="btn primary" id="bAdd">+ ${esc(t('Add a note'))}</button></div>
    <div class="board" id="board">${notes.map((n, i) => { const q = at(n); return `<div class="sticky" data-note="${esc(n.id)}" style="left:${q.x * 100}%;top:${q.y * 100}%;--bg:${NOTE_COLORS[n.color] || NOTE_COLORS.yellow};--rot:${Number(n.rot) || 0}deg;z-index:${i + 1}">
        <div class="sticky-text">${esc(n.text)}</div>
        <div class="sticky-foot">${avatar(byId('members', n.authorId))}<span class="small">${esc((memberName(n.authorId) || '').split(' ').slice(-1)[0])}</span><span class="grow"></span>
          ${canEdit(n) ? `<button class="sbtn" data-nedit="${esc(n.id)}" title="${esc(t('Edit'))}">✎</button><button class="sbtn" data-ndel="${esc(n.id)}" title="${esc(t('Delete'))}">🗑</button>` : ''}</div></div>`; }).join('')}
      ${notes.length ? '' : `<div class="board-empty">🗒️ ${esc(t('No notes yet. Add the first one!'))}</div>`}</div>`;
  $('#bAdd', main).addEventListener('click', () => noteModal(null));
  $$('[data-nedit]', main).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); noteModal(byId('notes', b.dataset.nedit)); }));
  $$('[data-ndel]', main).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); confirmBox(t('Delete this note?'), () => C.remove('notes', b.dataset.ndel)); }));
  // drag to move (mouse and touch); position is saved as a share of the board so it fits any screen
  const board = $('#board', main);
  $$('.sticky', board).forEach((el) => {
    el.addEventListener('dblclick', () => { const n = byId('notes', el.dataset.note); if (n && canEdit(n)) noteModal(n); });
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || e.button > 0) return;
      const br = board.getBoundingClientRect(), r = el.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      let moved = false;
      const z0 = el.style.zIndex;
      S.dragging = true; el.classList.add('dragging'); el.style.zIndex = notes.length + 10; el.setPointerCapture(e.pointerId);
      const pos = (ev) => ({ x: Math.min(Math.max(0, (ev.clientX - br.left - dx) / br.width), 1 - r.width / br.width), y: Math.min(Math.max(0, (ev.clientY - br.top - dy) / br.height), 1 - r.height / br.height) });
      const move = (ev) => { moved = true; const p = pos(ev); el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%'; };
      const up = async (ev) => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        el.classList.remove('dragging'); S.dragging = false;
        if (!moved) { el.style.zIndex = z0; return; } // a click or double-click: leave the note as it was
        const p = pos(ev);
        try { await C.save('notes', el.dataset.note, { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000, z: Date.now() }); } catch (er) { toast(errMsg(er), true); render(); }
      };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
  });
}
function noteModal(n) {
  const color = n?.color || 'yellow';
  modal({
    title: n ? t('Edit note') : t('Add a note'),
    body: `<div class="form-grid"><label class="field full">${esc(t('Note'))}<textarea name="text" maxlength="500" style="min-height:120px;background:${NOTE_COLORS[color]}" id="nText">${esc(n?.text || '')}</textarea></label>
      <div class="field full">${esc(t('Colour'))}<div class="note-colors">${Object.entries(NOTE_COLORS).map(([k, c]) => `<label><input type="radio" name="color" value="${k}" ${k === color ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></div></div>`,
    submit: n ? t('Save') : t('Add to board'),
    onOpen: (f) => $$('input[name=color]', f).forEach((r) => r.addEventListener('change', () => { $('#nText', f).style.background = NOTE_COLORS[r.value]; })),
    onSubmit: async (fd) => {
      if (!(fd.text || '').trim()) throw new Error(t('Write something on the note.'));
      if (n) await C.save('notes', n.id, { text: fd.text.trim(), color: fd.color || 'yellow' });
      else {
        // first free spot on a 5 x 3 grid (or a slightly shifted one when the board is full)
        const taken = rows('notes');
        const slots = [...Array(15)].map((_, i) => ({ x: 0.03 + (i % 5) * 0.19, y: 0.04 + Math.floor(i / 5) * 0.31 }));
        const free = slots.find((sl) => !taken.some((x) => Math.abs((Number(x.x) || 0) - sl.x) < 0.13 && Math.abs((Number(x.y) || 0) - sl.y) < 0.22));
        const spot = free || { x: 0.05 + Math.random() * 0.7, y: 0.05 + Math.random() * 0.6 };
        await C.save('notes', null, { teamId: C.myTeam() || null, text: fd.text.trim(), color: fd.color || 'yellow', x: spot.x, y: spot.y, rot: Math.round((Math.random() * 4 - 2) * 10) / 10, z: Date.now(), authorId: S.me.id, createdAt: Date.now() });
      }
    },
  });
}

// =================================================================== TASK CATEGORIES (company-wide; Leader and Supervisors define them)
const CAT_COLORS = ['#6c5ce7', '#0984e3', '#00b894', '#fdcb6e', '#e17055', '#d63031', '#e84393', '#636e72'];
function viewCategories(main) {
  const cats = C.categories(), edit = C.isManager();
  const count = (id) => tasks().filter((x) => x.categoryId === id).length;
  main.innerHTML = `
    <div class="page-head"><div class="grow"><h1>${esc(t('Config'))}</h1><div class="subtitle">${esc(t('Task templates to start new tasks from, and the business categories tasks are sorted into.'))}</div></div>
      ${edit ? `<button class="btn primary" id="tplNew">+ ${esc(t('New template'))}</button>` : ''}</div>
    ${templatesCard(edit)}
    <div class="card-head" style="margin:20px 0 8px"><h2 style="margin:0">🏷️ ${esc(t('Business categories'))}</h2><span class="count-badge">${cats.length}</span><span class="grow"></span>${edit ? `<button class="btn" id="catNew">+ ${esc(t('New category'))}</button>` : ''}</div>
    ${cats.length ? `<div class="cat-list">${cats.map((c, i) => `<div class="card cat-card" style="--cc:${safeColor(c.color)}">
        <div class="card-head"><span class="cat-tag full" style="--cc:${safeColor(c.color)}">${esc(c.name)}</span><span class="small muted">${esc(t('{n} tasks', { n: count(c.id) }))}</span><span class="grow"></span>
          ${edit ? `<button class="btn icon sm" data-catup="${esc(c.id)}" ${i ? '' : 'disabled'} title="${esc(t('Move up'))}">↑</button><button class="btn icon sm" data-catdown="${esc(c.id)}" ${i < cats.length - 1 ? '' : 'disabled'} title="${esc(t('Move down'))}">↓</button>
          <button class="btn sm" data-catedit="${esc(c.id)}">${esc(t('Edit'))}</button><button class="btn sm danger" data-catdel="${esc(c.id)}">${esc(t('Delete'))}</button>` : ''}</div>
        <div class="cat-def">${c.description ? esc(c.description) : `<span class="muted">${esc(t('No definition yet.'))}</span>`}</div>
        <a class="small" href="#/tasks" data-catshow="${esc(c.id)}">${esc(t('Show these tasks'))} →</a></div>`).join('')}</div>`
    : `<div class="card empty">🏷️ ${esc(edit ? t('No categories yet. Add the first one, for example Development, Testing or Meeting.') : t('No categories yet.'))}</div>`}`;
  $('#catNew', main)?.addEventListener('click', () => categoryModal(null));
  $('#tplNew', main)?.addEventListener('click', () => templateModal(null));
  $$('[data-tpledit]', main).forEach((b) => b.addEventListener('click', () => templateModal(byId('templates', b.dataset.tpledit))));
  $$('[data-tpldel]', main).forEach((b) => b.addEventListener('click', () => {
    const x = byId('templates', b.dataset.tpldel);
    confirmBox(t('Delete the template "{name}"? Tasks made from it are not changed.', { name: x.name }), () => C.remove('templates', x.id));
  }));
  $$('[data-catedit]', main).forEach((b) => b.addEventListener('click', () => categoryModal(byId('categories', b.dataset.catedit))));
  $$('[data-catdel]', main).forEach((b) => b.addEventListener('click', () => {
    const c = byId('categories', b.dataset.catdel), n = count(c.id);
    confirmBox(n ? t('Delete the category "{name}"? Its {n} tasks keep working and show no category.', { name: c.name, n }) : t('Delete the category "{name}"?', { name: c.name }), () => C.remove('categories', c.id));
  }));
  const swap = async (id, dir) => {
    const list = C.categories(), i = list.findIndex((c) => c.id === id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    try { await Promise.all(list.map((c, k) => ((c.order || 0) !== k + 1 ? C.save('categories', c.id, { order: k + 1 }) : null))); } catch (e) { toast(errMsg(e), true); }
  };
  $$('[data-catup]', main).forEach((b) => b.addEventListener('click', () => swap(b.dataset.catup, -1)));
  $$('[data-catdown]', main).forEach((b) => b.addEventListener('click', () => swap(b.dataset.catdown, 1)));
  $$('[data-catshow]', main).forEach((a) => a.addEventListener('click', () => {
    ui.tf = { ...(ui.tf || {}), cat: a.dataset.catshow, who: '', status: '', due: '', project: '', priority: '', q: '', group: 'project', view: 'list' }; remember();
  }));
}
function templatesCard(edit) {
  const list = C.templates();
  return `<div class="card"><div class="card-head"><h2>📋 ${esc(t('Task templates'))}</h2><span class="count-badge">${list.length}</span></div>
    ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>${esc(t('Name'))}</th><th>${esc(t('Category'))}</th><th>${esc(t('Estimated hours'))}</th><th>${esc(t('Description'))}</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>
      ${list.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td>${catTag(x, true) || `<span class="muted small">${esc(t('No category'))}</span>`}</td><td class="nowrap">${fmtHours(x.estHours)}</td>
        <td class="small muted tpl-desc">${esc((x.description || '').split('\n')[0])}</td>
        ${edit ? `<td class="nowrap" style="text-align:right"><button class="btn sm" data-tpledit="${esc(x.id)}">${esc(t('Edit'))}</button> <button class="btn sm danger" data-tpldel="${esc(x.id)}">${esc(t('Delete'))}</button></td>` : ''}</tr>`).join('')}
      </tbody></table></div>`
    : `<div class="muted">${esc(edit ? t('No templates yet. Add the tasks your teams do again and again, then pick them when creating a task.') : t('No templates yet.'))}</div>`}
  </div>`;
}
function templateModal(x) {
  modal({
    title: x ? t('Edit template') : t('New template'),
    body: `<div class="form-grid"><label class="field full">${esc(t('Name'))}<input type="text" name="name" maxlength="120" value="${esc(x?.name || '')}" placeholder="${esc(t('e.g. Monthly sales report'))}"></label>
      <label class="field">${esc(t('Business category'))}<select name="categoryId">${catOptions(x?.categoryId || '')}</select></label>
      <label class="field">${esc(t('Estimated hours'))}<input type="number" name="estHours" min="0" max="1000" step="0.5" value="${esc(x?.estHours ?? 8)}"></label>
      <label class="field full">${esc(t('Description'))} <span class="muted small">(${esc(t('optional'))})</span><textarea name="description" maxlength="3000">${esc(x?.description || '')}</textarea></label></div>`,
    onSubmit: async (fd) => {
      const name = (fd.name || '').trim(), est = Number(fd.estHours);
      if (!name) throw new Error(t('Write a name.'));
      if (!(est >= 0 && est <= 1000)) throw new Error(t('Estimated hours must be between 0 and 1000.'));
      if (C.templates().some((y) => y.id !== x?.id && y.name.toLowerCase() === name.toLowerCase())) throw new Error(t('A template with this name already exists.'));
      const data = { name, categoryId: fd.categoryId || null, estHours: est, description: (fd.description || '').trim() };
      if (x) await C.save('templates', x.id, data);
      else await C.save('templates', null, { ...data, createdBy: S.me.id, createdAt: Date.now() });
      toast(t('Saved.'));
    },
  });
}
function categoryModal(c) {
  const color = c?.color || CAT_COLORS[C.categories().length % CAT_COLORS.length];
  modal({
    title: c ? t('Edit category') : t('New category'),
    body: `<div class="form-grid"><label class="field full">${esc(t('Name'))}<input type="text" name="name" maxlength="60" value="${esc(c?.name || '')}" placeholder="${esc(t('e.g. Development'))}"></label>
      <div class="field full">${esc(t('Colour'))}<div class="note-colors">${CAT_COLORS.map((k) => `<label><input type="radio" name="color" value="${k}" ${k === color ? 'checked' : ''}><span style="background:${k}"></span></label>`).join('')}</div></div>
      <label class="field full">${esc(t('Definition'))}<textarea name="description" maxlength="3000" class="desc-area" placeholder="${esc(t('What counts as this kind of task, what is expected, examples...'))}">${esc(c?.description || '')}</textarea></label></div>`,
    onSubmit: async (fd) => {
      const name = (fd.name || '').trim();
      if (!name) throw new Error(t('Write a name.'));
      if (C.categories().some((x) => x.id !== c?.id && x.name.toLowerCase() === name.toLowerCase())) throw new Error(t('A category with this name already exists.'));
      const data = { name, color: fd.color || color, description: (fd.description || '').trim() };
      if (c) await C.save('categories', c.id, data);
      else await C.save('categories', null, { ...data, order: C.categories().length + 1, createdBy: S.me.id, createdAt: Date.now() });
      toast(t('Saved.'));
    },
  });
}
