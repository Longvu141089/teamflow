// Reusable UI pieces: avatars, flags, progress, effort, modals, drawer.
import { esc, byId, today, isOverdue, parse, S } from './core.js';
import { t, lang } from './i18n.js';

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export const PRIORITIES = ['urgent', 'high', 'normal', 'low'];
export const PRIORITY_COLOR = { urgent: '#d92d2e', high: '#f2a600', normal: '#2160c4', low: '#a2a8b3' };
export const STATUSES = ['todo', 'in_progress', 'review', 'done'];
export const STATUS_COLOR = { todo: '#8a909b', in_progress: '#257de0', review: '#6a4ce2', done: '#0a8a2a' };
export const PROJECT_STATUSES = ['planning', 'active', 'at_risk', 'on_hold', 'completed'];
export const statusLabel = (s) => t({ todo: 'To do', in_progress: 'In progress', review: 'In review', done: 'Done' }[s] || s);
export const priorityLabel = (p) => t({ urgent: 'Urgent', high: 'High', normal: 'Normal', low: 'Low' }[p] || p);
export const projectStatusLabel = (s) => t({ planning: 'Planning', active: 'Active', at_risk: 'At risk', on_hold: 'On hold', completed: 'Completed' }[s] || s);
export const roleLabel = (r) => t({ leader: 'Leader', supervisor: 'Supervisor', member: 'Member' }[r] || r);
export const leaveLabel = (x) => t({ vacation: 'Vacation', sick: 'Sick leave', personal: 'Personal', other: 'Other' }[x] || x);
export const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

// ---------- dates
export function fmtDate(s, withYear) {
  if (!s) return '';
  const d = parse(s);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const opts = { day: 'numeric', month: 'short' };
  if (withYear || !sameYear) opts.year = '2-digit';
  return d.toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', opts);
}
export function fmtDay(s) {
  const d = parse(s);
  return d.toLocaleDateString(lang() === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'numeric' });
}
export function fmtHours(h) { const n = Math.round((Number(h) || 0) * 10) / 10; return `${n}${t('h')}`; }
export function relDue(s) {
  if (!s) return '';
  const td = today();
  const n = Math.round((parse(s) - parse(td)) / 864e5);
  if (n === 0) return t('today');
  if (n === 1) return t('tomorrow');
  if (n === -1) return t('yesterday');
  return n < 0 ? t('{n} days late', { n: -n }) : t('in {n} days', { n });
}

// ---------- people
const initials = (name) => String(name || '?').trim().split(/\s+/).map((w) => w[0]).slice(-2).join('').toUpperCase();
export function avatar(m, cls = '') {
  if (!m) return `<span class="avatar noone ${cls}" title="${esc(t('Unassigned'))}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg></span>`;
  const team = byId('teams', m.teamId);
  const bg = team?.color || (m.role === 'leader' ? '#111418' : '#6b7280');
  return `<span class="avatar ${cls}" style="background:${esc(bg)}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
}
export function person(id, showName = true) {
  const m = byId('members', id);
  return `<span class="person">${avatar(m)}${showName ? `<span class="nm">${m ? esc(m.name) : `<span class="muted">${esc(t('Unassigned'))}</span>`}</span>` : ''}</span>`;
}
export function roleTag(r) { return `<span class="tag role-${esc(r)}">${esc(roleLabel(r))}</span>`; }
export function teamTag(teamId) {
  const tm = byId('teams', teamId);
  if (!tm) return `<span class="muted">${esc(t('No team'))}</span>`;
  return `<span class="tag" style="background:${esc(tm.color)}22;color:#111418"><span style="width:8px;height:8px;border-radius:50%;background:${esc(tm.color)}"></span>${esc(tm.name)}</span>`;
}

// ---------- task bits
export function flag(p) {
  const c = PRIORITY_COLOR[p] || PRIORITY_COLOR.normal;
  return `<span class="flag"><svg viewBox="0 0 16 16"><path d="M3 1v14" stroke="${c}" stroke-width="1.6"/><path d="M3.5 2h9.5l-2.3 3.5L13 9H3.5z" fill="${c}"/></svg>${esc(priorityLabel(p))}</span>`;
}
export function statusIcon(s) {
  const title = esc(statusLabel(s));
  if (s === 'done') return `<svg class="status-ico" viewBox="0 0 18 18" aria-label="${title}"><title>${title}</title><circle cx="9" cy="9" r="8" fill="#0a8a2a"/><path d="M5.2 9.2l2.4 2.4 5-5" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`;
  if (s === 'in_progress') return `<svg class="status-ico" viewBox="0 0 18 18" aria-label="${title}"><title>${title}</title><circle cx="9" cy="9" r="7.3" fill="none" stroke="#257de0" stroke-width="1.6"/><path d="M9 3.5a5.5 5.5 0 0 1 0 11z" fill="#257de0"/></svg>`;
  if (s === 'review') return `<svg class="status-ico" viewBox="0 0 18 18" aria-label="${title}"><title>${title}</title><circle cx="9" cy="9" r="7.3" fill="none" stroke="#6a4ce2" stroke-width="1.6"/><circle cx="9" cy="9" r="4.2" fill="#6a4ce2"/></svg>`;
  return `<svg class="status-ico" viewBox="0 0 18 18" aria-label="${title}"><title>${title}</title><circle cx="9" cy="9" r="7.3" fill="none" stroke="#9aa1ac" stroke-width="1.6" stroke-dasharray="2.6 2.2"/></svg>`;
}
export function progress(p) {
  const v = Math.max(0, Math.min(100, Math.round(Number(p) || 0)));
  return `<div class="prog"><div class="bar"><i style="width:${v}%"></i></div><span class="pct">${v}%</span></div>`;
}
export function effort(v, editable = false, taskId = '') {
  let h = `<span class="effort ${editable ? 'editable' : ''}" ${editable ? `data-effort="${esc(taskId)}"` : ''} title="${esc(t('Effort rating'))}: ${Number(v) || 0}/5">`;
  for (let i = 1; i <= 5; i++) h += `<span class="${i <= (Number(v) || 0) ? 'on' : ''}" data-v="${i}">💪</span>`;
  return h + '</span>';
}
export function dueCell(tk) {
  if (!tk.dueDate) return '<span class="muted">-</span>';
  return `<span class="${isOverdue(tk) ? 'red' : ''}">${esc(fmtDate(tk.dueDate))}</span>`;
}
export const commentIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v11H9l-5 4z" stroke-linejoin="round"/></svg>';
export function projectTag(p) {
  if (!p) return '';
  return `<span class="tag solid" style="background:${esc(p.color || '#257de0')}">${esc(p.name)}</span>`;
}
export function projectStatusTag(s) { return `<span class="tag st-${esc(s)}">${esc(projectStatusLabel(s))}</span>`; }

// ---------- options
export function options(list, selected, { empty } = {}) {
  let h = empty !== undefined ? `<option value="">${esc(empty)}</option>` : '';
  list.forEach(([v, label]) => { h += `<option value="${esc(v)}" ${String(v) === String(selected ?? '') ? 'selected' : ''}>${esc(label)}</option>`; });
  return h;
}

// ---------- modal
export function modal({ title, body, submit = t('Save'), wide = false, onSubmit, extraButtons = '', onOpen }) {
  closeModal();
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.id = 'modal';
  ov.innerHTML = `<form class="modal ${wide ? 'wide' : ''}" novalidate>
    <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="btn ghost icon" data-close aria-label="${esc(t('Close'))}">✕</button></div>
    <div class="modal-body">${body}<div class="err" data-err></div></div>
    <div class="modal-foot">${extraButtons}<span class="grow"></span><button type="button" class="btn" data-close>${esc(t('Cancel'))}</button>${onSubmit ? `<button class="btn primary" type="submit">${esc(submit)}</button>` : ''}</div>
  </form>`;
  document.body.appendChild(ov);
  const form = $('form', ov);
  $$('[data-close]', ov).forEach((b) => b.addEventListener('click', closeModal));
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeModal(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    const errEl = $('[data-err]', form);
    errEl.textContent = '';
    const fd = Object.fromEntries(new FormData(form).entries());
    $$('input[type=checkbox]', form).forEach((c) => { if (c.name && !c.dataset.multi) fd[c.name] = c.checked; });
    $$('input[type=checkbox][data-multi]', form).forEach((c) => { (fd[c.name + '[]'] ||= []); if (c.checked) fd[c.name + '[]'].push(c.value); });
    btn.disabled = true;
    try {
      const keep = await onSubmit(fd, form);
      if (keep !== 'keep') closeModal();
    } catch (err) {
      console.error(err);
      errEl.textContent = err.code === 'permission-denied' ? t('You do not have permission to do this.') : (err.message || String(err));
    } finally { btn.disabled = false; }
  });
  const first = $('input:not([type=hidden]):not([type=checkbox]), select, textarea', form);
  if (first) setTimeout(() => first.focus(), 30);
  onOpen?.(form);
  return form;
}
export function closeModal() { $('#modal')?.remove(); }
export function confirmBox(message, onYes, yesLabel = t('Delete')) {
  modal({
    title: t('Please confirm'), body: `<p>${esc(message)}</p>`, submit: yesLabel,
    onSubmit: async () => { await onYes(); },
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('#modal')) closeModal(); else if ($('#drawer')) closeDrawer(); }
});

// ---------- drawer
export function drawer(html) {
  closeDrawer();
  const wrap = document.createElement('div');
  wrap.id = 'drawer';
  wrap.innerHTML = `<div class="drawer-overlay" data-close></div><aside class="drawer" role="dialog">${html}</aside>`;
  document.body.appendChild(wrap);
  $$('[data-close]', wrap).forEach((b) => b.addEventListener('click', closeDrawer));
  return $('.drawer', wrap);
}
export function closeDrawer() { const d = $('#drawer'); if (d) { d.remove(); S.openTask = null; } }

// ---------- tooltip for charts
let tipEl;
export function tip(e, html) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); }
  if (!html) { tipEl.style.display = 'none'; return; }
  tipEl.innerHTML = html; tipEl.style.display = 'block';
  const x = Math.min(window.innerWidth - tipEl.offsetWidth - 8, e.clientX + 12);
  tipEl.style.left = x + 'px'; tipEl.style.top = (e.clientY + 14) + 'px';
}
export function bindTips(root) {
  $$('[data-tip]', root).forEach((el) => {
    el.addEventListener('mousemove', (e) => tip(e, el.dataset.tip));
    el.addEventListener('mouseleave', (e) => tip(e, ''));
  });
}
