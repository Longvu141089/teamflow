// Sample placeholder data (Leader only: My account > Sample data). Dates are relative to today.
import * as C from './core.js';
import { S, rows, byId, addDays, today } from './core.js';
import { t } from './i18n.js';

export const SAMPLE_PASSWORD = 'Demo@123';

class Batcher {
  constructor() { this.b = C.batch(); this.n = 0; this.done = Promise.resolve(); }
  set(c, id, data) { const r = this.b.set(c, id, { ...data, sample: true }); if (++this.n >= 400) this.flush(); return r; }
  newId(c) { return this.b.newId(c); }
  flush() { if (!this.n) return; const b = this.b; this.done = this.done.then(() => b.commit()); this.b = C.batch(); this.n = 0; }
  async end() { this.flush(); await this.done; }
}

export async function loadSampleData(prog) {
  const day = (n) => addDays(today(), n);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // teams
  prog(t('Creating teams...'));
  const B = new Batcher();
  const teamDefs = [['Development', '#257de0', 'Web, mobile and back-end'], ['Design & QA', '#ee7fac', 'UX/UI design and testing'], ['Operations', '#00b894', 'IT infrastructure, data and support']];
  const T = teamDefs.map(([name, color, description]) => B.set('teams', null, { name, color, description }));
  await B.end();

  // people
  const people = [
    ['sup.dev', 'Sam Tran', 'supervisor', 0, 'Engineering Supervisor', 'Architecture, Node.js, Code review', 40],
    ['sup.ops', 'Jordan Le', 'supervisor', 2, 'Operations Supervisor', 'Networking, ITIL, Vendors', 40],
    ['sup.qa', 'Hanh Dinh', 'supervisor', 1, 'Design & QA Supervisor', 'UX, Test strategy', 40],
    ['minh', 'Minh Nguyen', 'member', 0, 'Senior Developer', 'JavaScript, React, SQL', 40],
    ['lan', 'Lan Pham', 'member', 0, 'Developer', 'Node.js, REST APIs, Testing', 40],
    ['huy', 'Huy Do', 'member', 0, 'Mobile Developer', 'Flutter, Kotlin, Swift', 40],
    ['thao', 'Thao Vo', 'member', 0, 'Junior Developer', 'HTML, CSS, JavaScript', 40],
    ['khoa', 'Khoa Bui', 'member', 0, 'Back-end Developer', 'Python, PostgreSQL, Docker', 32],
    ['mai', 'Mai Hoang', 'member', 1, 'UI/UX Designer', 'Figma, Prototyping, User research', 40],
    ['an', 'An Dang', 'member', 1, 'QA Engineer', 'Manual testing, Selenium', 40],
    ['linh', 'Linh Truong', 'member', 1, 'QA Engineer', 'Automation, Cypress', 24],
    ['quang', 'Quang Ly', 'member', 1, 'Graphic Designer', 'Illustrator, Branding', 40],
    ['tuan', 'Tuan Ngo', 'member', 2, 'System Administrator', 'Windows Server, Backup', 40],
    ['ha', 'Ha Duong', 'member', 2, 'Data Analyst', 'SQL, Power BI, Excel', 40],
    ['phuc', 'Phuc Vu', 'member', 2, 'Support Specialist', 'Helpdesk, Hardware', 40],
    ['trang', 'Trang Mac', 'member', 2, 'Network Engineer', 'Cisco, Firewalls, VPN', 40],
    ['vy', 'Vy Lam', 'member', null, 'Business Analyst', 'Requirements, BPMN', 40],
    ['bao', 'Bao Ha', 'member', null, 'Intern', 'Java, Git', 20],
  ];
  const M = { leader: S.me.id };
  let i = 0;
  for (const [username, name, role, team, title, skills, weeklyHours] of people) {
    prog(t('Creating login {i} of {n}...', { i: ++i, n: people.length }));
    const login = username.length < 3 ? `${username}.${name.split(' ').slice(-1)[0].toLowerCase()}` : username;
    const fields = { username: login, name, role, teamId: team == null ? null : T[team], title, skills, weeklyHours, sample: true };
    try {
      M[username] = await C.createMemberLogin(fields, SAMPLE_PASSWORD);
    } catch (e) {
      // login ID already used (e.g. sample data loaded before): add the person without a login
      M[username] = await C.save('members', null, { ...fields, username: '', active: true, createdAt: Date.now() });
    }
  }

  prog(t('Creating projects and tasks...'));
  const P = {};
  const projDefs = [
    ['cpr', 'Customer Portal Revamp', 'CPR', 'active', '#257de0', 0, 'sup.dev', -60, 35, 'Rebuild the customer self-service portal.\n- Phase 1: login, profile, invoices\n- Phase 2: support tickets\nRisk: billing API is late.'],
    ['mob', 'Mobile App v2', 'MOB', 'at_risk', '#f47230', 0, 'sup.dev', -45, 10, 'Field-staff app: push notifications + offline mode.\nBehind schedule: UI review took longer than planned.'],
    ['dwh', 'Data Warehouse Migration', 'DWH', 'active', '#00b894', 2, 'sup.ops', -30, 60, 'Move reporting to the new warehouse. Keep old reports running until cut-over.'],
    ['net', 'Office Network Upgrade', 'NET', 'completed', '#6a4ce2', 2, 'sup.ops', -90, -20, 'Switches and Wi-Fi replaced on floors 2-4. Closed.'],
    ['brd', 'Brand Refresh', 'BRD', 'planning', '#ee7fac', 1, 'sup.qa', 14, 100, 'New brand guideline, templates and banners.'],
    ['hlp', 'Internal Helpdesk Tool', 'HLP', 'on_hold', '#f2a600', 2, 'sup.ops', -20, 40, 'Paused until the warehouse cut-over is finished.'],
  ];
  const PH = {};
  projDefs.forEach(([key, name, code, status, color, team, owner, s, d, notes]) => {
    const phases = [['Preparation', '#6a4ce2'], ['Execution', '#ee7fac'], ['Testing & Launch', '#00b894']].map(([n, c], k) => ({ id: `ph${key}${k}`, name: t(n), color: c }));
    PH[key] = phases.map((x) => x.id);
    P[key] = B.set('projects', null, { name, code, status, color, teamId: T[team], ownerId: M[owner], startDate: day(s), dueDate: day(d), notes, phases, createdAt: Date.now() });
  });
  const teamOf = { cpr: 0, mob: 0, dwh: 2, net: 2, brd: 1, hlp: 2 };

  // [project, phase, title, assignee, lead, priority, status, start, due, est, progress, effort, completed]
  const TK = [
    ['cpr', 0, 'Creation of project team', 'sup.dev', 'leader', 'urgent', 'done', -60, -56, 6, 100, 3, -56],
    ['cpr', 0, 'Project proposal approval', 'vy', 'leader', 'high', 'done', -58, -54, 8, 100, 4, -53],
    ['cpr', 0, 'Budget acquisition', 'vy', 'leader', 'normal', 'done', -55, -45, 6, 100, 3, -44],
    ['cpr', 0, 'Requirements definition', 'vy', 'sup.dev', 'normal', 'done', -45, -35, 30, 100, 4, -33],
    ['cpr', 1, 'UI designing', 'mai', 'sup.dev', 'normal', 'done', -35, -21, 50, 100, 5, -20],
    ['cpr', 1, 'Database development', 'khoa', 'sup.dev', 'normal', 'in_progress', -21, -3, 60, 75, 4, null],
    ['cpr', 1, 'API development', 'lan', 'sup.dev', 'high', 'in_progress', -14, 4, 70, 55, 3, null],
    ['cpr', 1, 'Login & profile pages', 'minh', 'sup.dev', 'high', 'in_progress', -10, 2, 40, 60, 0, null],
    ['cpr', 1, 'Invoice history page', 'thao', 'minh', 'normal', 'todo', -2, 0, 24, 10, 0, null],
    ['cpr', 1, 'Change management planning', 'vy', 'leader', 'normal', 'todo', 1, 6, 16, 0, 0, null],
    ['cpr', 2, 'Initial testing', 'an', 'sup.dev', 'low', 'todo', 5, 12, 24, 0, 0, null],
    ['cpr', 2, 'Usability testing', 'mai', 'sup.dev', 'low', 'todo', 12, 18, 20, 0, 0, null],
    ['cpr', 2, 'User training', null, 'sup.dev', 'normal', 'todo', 22, 28, 16, 0, 0, null],
    ['cpr', 2, 'Pilot program', null, 'leader', 'high', 'todo', 25, 35, 40, 0, 0, null],
    ['cpr', 1, 'Weekly status report', 'sup.dev', 'leader', 'normal', 'todo', 0, 0, 2, 0, 0, null],
    ['cpr', 1, 'Accessibility checklist', 'thao', 'mai', 'low', 'todo', 2, 9, 8, 0, 0, null],
    ['mob', 0, 'Release scope sign-off', 'sup.dev', 'leader', 'urgent', 'done', -45, -40, 4, 100, 2, -38],
    ['mob', 0, 'Offline mode technical spike', 'huy', 'sup.dev', 'high', 'done', -40, -30, 30, 100, 5, -29],
    ['mob', 1, 'Push notifications service', 'huy', 'sup.dev', 'urgent', 'in_progress', -25, -6, 60, 70, 4, null],
    ['mob', 1, 'Offline sync engine', 'minh', 'sup.dev', 'urgent', 'in_progress', -20, -2, 80, 65, 0, null],
    ['mob', 1, 'New app screens (UI review)', 'mai', 'sup.dev', 'high', 'review', -18, -8, 40, 90, 4, null],
    ['mob', 1, 'App store assets', 'quang', 'mai', 'low', 'todo', -5, 3, 12, 0, 0, null],
    ['mob', 2, 'Regression test round 1', 'linh', 'sup.dev', 'high', 'todo', 0, 5, 30, 0, 0, null],
    ['mob', 2, 'Beta release to field staff', 'huy', 'leader', 'high', 'todo', 6, 10, 10, 0, 0, null],
    ['mob', 1, 'Crash reporting integration', 'bao', 'huy', 'normal', 'done', -12, -9, 10, 100, 2, -5],
    ['mob', 1, 'Fix login crash on Android 15', 'huy', 'sup.dev', 'urgent', 'in_progress', -1, 1, 6, 40, 0, null],
    ['dwh', 0, 'Inventory existing reports', 'ha', 'sup.ops', 'normal', 'done', -30, -22, 20, 100, 4, -23],
    ['dwh', 0, 'Warehouse server setup', 'tuan', 'sup.ops', 'high', 'done', -25, -15, 24, 100, 3, -14],
    ['dwh', 1, 'ETL pipelines - sales data', 'khoa', 'sup.ops', 'high', 'in_progress', -12, 8, 50, 40, 0, null],
    ['dwh', 1, 'ETL pipelines - HR data', 'ha', 'sup.ops', 'normal', 'in_progress', -5, 15, 40, 20, 0, null],
    ['dwh', 1, 'Rebuild sales dashboard in Power BI', 'ha', 'sup.ops', 'normal', 'todo', 10, 30, 40, 0, 0, null],
    ['dwh', 1, 'Backup & restore procedure', 'tuan', 'sup.ops', 'urgent', 'todo', -4, -1, 12, 30, 0, null],
    ['dwh', 2, 'Data validation tests', 'an', 'sup.ops', 'normal', 'todo', 30, 45, 30, 0, 0, null],
    ['dwh', 2, 'Cut-over weekend', 'tuan', 'leader', 'urgent', 'todo', 55, 58, 16, 0, 0, null],
    ['dwh', 1, 'Sales data mapping review', 'khoa', 'sup.ops', 'high', 'todo', -1, 0, 4, 0, 0, null],
    ['dwh', 0, 'Access request for HR database', 'ha', 'sup.ops', 'normal', 'review', -6, 3, 2, 80, 0, null],
    ['net', 0, 'Site survey', 'trang', 'sup.ops', 'normal', 'done', -90, -84, 16, 100, 4, -85],
    ['net', 1, 'Replace core switches', 'trang', 'sup.ops', 'urgent', 'done', -80, -60, 40, 100, 5, -55],
    ['net', 1, 'Install Wi-Fi access points', 'phuc', 'trang', 'high', 'done', -60, -40, 40, 100, 3, -38],
    ['net', 2, 'Network acceptance test', 'trang', 'sup.ops', 'high', 'done', -38, -25, 12, 100, 4, -24],
    ['brd', 0, 'Brand audit', 'quang', 'sup.qa', 'normal', 'todo', 14, 24, 20, 0, 0, null],
    ['brd', 0, 'Agency shortlist', null, 'sup.qa', 'low', 'todo', 14, 20, 6, 0, 0, null],
    ['brd', 1, 'Template set (slides, docs)', 'mai', 'sup.qa', 'normal', 'todo', 30, 60, 40, 0, 0, null],
    ['hlp', 0, 'Pick helpdesk software', 'phuc', 'sup.ops', 'normal', 'done', -20, -12, 10, 100, 3, -12],
    ['hlp', 1, 'Configure ticket categories', 'phuc', 'sup.ops', 'low', 'todo', -8, -2, 8, 25, 0, null],
  ];
  // task categories with definitions; tasks get one by keywords in their title
  const CATS = [
    ['Development', '#6c5ce7', 'Building or changing software: new features, fixes, integrations. Done means code reviewed and merged.', /develop|engine|service|page|api|pipeline|crash|sync|login|database|etl|configure/i],
    ['Testing', '#00b894', 'Checking that something works: test plans, test rounds, reviews before release.', /test|review|qa|accessibility/i],
    ['Design', '#e84393', 'Screens, brand material and templates, up to sign-off.', /design|screen|brand|template|logo|assets/i],
    ['Operations', '#0984e3', 'Setting up and running equipment, tools and services for the office.', /install|wi-fi|helpdesk|server|hardware|inventory|migration/i],
    ['Planning & meetings', '#e17055', 'Planning, reporting and meetings; no direct product output.', /plan|report|status|kick|meeting|pick|release/i],
  ].map(([name, color, description, re], k) => ({ id: B.set('categories', null, { name, color, description, order: k + 1, createdBy: S.me.id, createdAt: Date.now() }), re }));
  const catId = (name) => CATS.find((c, k) => ['Development', 'Testing', 'Design', 'Operations', 'Planning & meetings'][k] === name)?.id || null;
  [['Weekly status report', 'Planning & meetings', 2], ['Regression test round', 'Testing', 16], ['Bug fix (small)', 'Development', 4],
    ['New laptop setup', 'Operations', 3], ['Customer meeting + minutes', 'Planning & meetings', 2], ['Landing page design', 'Design', 12]]
    .forEach(([name, cat, est]) => B.set('templates', null, { name, categoryId: catId(cat), estHours: est, description: '', createdBy: S.me.id, createdAt: Date.now() }));
  const catFor = (title) => CATS.find((c) => c.re.test(title))?.id || null;
  const tasksMade = [];
  // a few tasks shared by two people (second person, hours, their own status, progress)
  const SECOND = { 'Offline sync engine': ['bao', 30, 'in_progress', 40], 'ETL pipelines - sales data': ['ha', 20, 'todo', 0], 'Install Wi-Fi access points': ['trang', 16, 'done', 100] };
  TK.forEach(([pk, ph, title, a, lead, priority, status, s, d, est, progress, eff, comp]) => {
    const parts = {}, ids = [];
    if (a) { ids.push(M[a]); parts[M[a]] = { hours: est, status, progress, completedAt: comp == null ? null : day(comp) }; }
    const two = SECOND[title];
    if (two) { ids.push(M[two[0]]); parts[M[two[0]]] = { hours: two[1], status: two[2], progress: two[3], completedAt: two[2] === 'done' ? day(comp ?? 0) : null }; }
    const top = ids.length > 1 ? C.rollUp(parts) : { status, progress, completedAt: comp == null ? null : day(comp) };
    // a checklist of subtasks on a few tasks: [title, assignee (index in ids), day offset, done]
    const SUBS = {
      'Offline sync engine': [['Conflict rules', 0, -6, true], ['Local storage layer', 1, -2, true], ['Retry queue', 0, 2, false], ['Sync tests on slow network', 1, 5, false]],
      'Database development': [['Tables and keys', 0, -10, true], ['Invoice indexes', 0, 1, false], ['Seed test data', 0, 3, false]],
      'Login & profile pages': [['Login form', 0, -4, true], ['Forgot password flow', 0, 2, false]],
    }[title];
    const subtasks = {};
    (SUBS || []).forEach(([st, who, off, done], k) => { subtasks[C.newId('tasks')] = { title: st, assigneeId: ids[who] || null, due: day(off), done, doneAt: done ? day(Math.min(off, 0)) : null, order: k + 1 }; });
    const id = B.set('tasks', null, {
      projectId: P[pk], teamId: T[teamOf[pk]], phaseId: PH[pk][ph], title, description: `${t('Sample task')}: ${title}`,
      assigneeIds: ids, parts, assigneeId: null, leadId: lead ? M[lead] : null, priority, startDate: day(s), dueDate: day(d),
      estHours: Object.values(parts).reduce((x, y) => x + y.hours, 0) || est, effort: eff, ...top, createdBy: S.me.id, createdAt: Date.now(),
      ...(SUBS ? { subtasks } : {}),
      categoryId: catFor(title),
    });
    tasksMade.push({ id, pk, a, s, d, status, comp, est, title });
  });
  const tid = (title) => tasksMade.find((x) => x.title === title);
  const cm = [
    ['Database development', 'sup.dev', 'Schema looks good. Please add indexes for invoice lookups before Friday.'],
    ['Database development', 'leader', 'This is overdue - what is blocking you? Let us talk at stand-up.'],
    ['Push notifications service', 'sup.dev', 'Keys are in the shared vault. Ping me if you need access.'],
    ['Offline sync engine', 'leader', 'Top priority this week.'],
    ['New app screens (UI review)', 'sup.dev', 'Two screens left to approve. Great work so far.'],
    ['UI designing', 'leader', 'Excellent design work, customers loved the prototype.'],
    ['Replace core switches', 'sup.ops', 'Finished late because of vendor delivery, not team performance.'],
    ['Backup & restore procedure', 'sup.ops', 'Needed before the ETL jobs go live - please prioritise.'],
  ];
  cm.forEach(([title, who, body]) => { const x = tid(title); B.set('comments', null, { taskId: x.id, teamId: T[teamOf[x.pk]], authorId: M[who], body, createdAt: C.serverTimestamp() }); });

  prog(t('Creating time logs, leave and shifts...'));
  const memberTeam = (u) => { const p = people.find((x) => x[0] === u); return p && p[3] != null ? T[p[3]] : null; };
  tasksMade.forEach((x) => {
    if (!x.a || x.a === 'leader' || x.s > 0) return;
    const end = x.status === 'done' ? (x.comp ?? x.d) : 0;
    let budget = x.status === 'done' ? x.est * (0.85 + rnd() * 0.35) : x.est * 0.5;
    for (let o = x.s; o <= end && budget > 0; o++) {
      const dt = day(o);
      if (C.isWeekend(dt) || rnd() < 0.3) continue;
      const h = Math.max(0.5, Math.round(Math.min(budget, [1, 2, 2, 3, 4, 4, 6][Math.floor(rnd() * 7)]) * 2) / 2);
      budget -= h;
      B.set('timelogs', null, { memberId: M[x.a], teamId: memberTeam(x.a), projectId: P[x.pk], taskId: x.id, date: dt, hours: h, note: ['Working on it', 'Pairing session', 'Fixes after review', 'Research', 'Implementation', ''][Math.floor(rnd() * 6)], createdAt: C.serverTimestamp() });
    }
  });
  [['an', 'vacation', 2, 6, 'Family trip', 'approved', 'sup.qa'], ['mai', 'sick', -3, -2, 'Flu', 'approved', 'sup.qa'], ['tuan', 'personal', 8, 8, 'Moving house', 'pending', null],
    ['linh', 'vacation', 15, 22, 'Year-end holiday', 'pending', null], ['huy', 'vacation', 20, 24, 'Wedding', 'approved', 'leader'], ['phuc', 'other', -10, -9, 'Training course', 'approved', 'sup.ops'],
    ['thao', 'vacation', 3, 3, 'Exam', 'rejected', 'sup.dev'], ['minh', 'personal', 12, 13, 'Personal matters', 'pending', null], ['sup.dev', 'vacation', 9, 10, 'Short trip', 'pending', null]]
    .forEach(([u, type, s, e, reason, status, by]) => B.set('timeoff', null, { memberId: M[u], teamId: memberTeam(u), type, start: day(s), end: day(e), reason, status, reviewedBy: by ? M[by] : null, createdAt: Date.now() }));
  const shiftUsers = [['phuc', '07:00', '15:00'], ['tuan', '09:00', '17:00'], ['trang', '13:00', '21:00'], ['ha', '08:00', '16:30']];
  for (let o = -7; o <= 21; o++) {
    const dt = day(o); const wd = C.parse(dt).getDay();
    if (wd === 0) continue;
    shiftUsers.forEach(([u, s, e], k) => {
      if (wd === 6 && k % 2 !== (Math.abs(o) % 2)) return;
      B.set('shifts', null, { memberId: M[u], teamId: memberTeam(u), date: dt, start: s, end: e, note: wd === 6 ? 'Weekend on-call' : '' });
    });
  }
  // notices, sticky notes and last week's reports
  B.set('announcements', null, { title: 'Year-end party on 27 Dec', body: 'Dinner at 18:30, location will follow. Please reply to your Supervisor by Friday.', teamId: null, expires: day(10), authorId: S.me.id, createdAt: Date.now() });
  B.set('announcements', null, { title: 'Code freeze from 22 Dec', body: 'Only urgent fixes until 3 Jan.', teamId: T[0], expires: day(16), authorId: M['sup.dev'], createdAt: Date.now() - 864e5 });
  [['Remember: demo for the customer on Friday 10:00', 'yellow', 'sup.dev'], ['Idea: dark mode for the mobile app?', 'pink', 'mai'], ['Need test devices: 2 Android, 1 iPhone', 'green', 'huy'],
    ['Stand-up moves to 9:15 next week', 'blue', 'sup.dev'], ['Great job on the release 🎉', 'orange', 'lan']]
    .forEach(([text, color, who], k) => B.set('notes', null, { teamId: T[0], text, color, x: 0.03 + (k % 4) * 0.24, y: 0.05 + Math.floor(k / 4) * 0.4, rot: [-1.5, 1, -0.5, 1.5, -1][k], z: k, authorId: M[who], createdAt: Date.now() }));
  const lastWeek = C.startOfWeek(addDays(today(), -7));
  [['minh', 'Done: invoice API endpoints, code review for Lan.\nIn progress: offline sync engine (65%).\nProblem: waiting for test data from QA.\nNext week: finish sync engine.'],
    ['lan', 'Done: login page fixes.\nIn progress: API development.\nNext week: start invoice history page.'],
    ['sup.dev', 'Team on track except the database task (overdue, discussed with Khoa).\nNext week: release planning for Mobile App v2.']]
    .forEach(([u, body]) => { const p = people.find((x) => x[0] === u); B.set('reports', C.reportId(M[u], lastWeek), { memberId: M[u], teamId: T[p[3]], role: p[2], week: lastWeek, body, lockAt: C.parse(addDays(lastWeek, 7)).getTime(), createdAt: Date.now() }); });
  await B.end();
  prog('');
}

export async function removeSampleData(prog) {
  prog(t('Removing sample data...'));
  const B = new Batcher();
  for (const c of ['teams', 'projects', 'tasks', 'comments', 'timelogs', 'timeoff', 'shifts', 'reports', 'rcomments', 'notes', 'announcements', 'categories', 'templates']) {
    rows(c).filter((r) => r.sample).forEach((r) => B.set(c, r.id, { del: true }));
  }
  await B.end();
  // members: switch off their sign-in, then hide them
  for (const m of rows('members').filter((x) => x.sample)) await C.updateMember(m, { active: false, del: true, teamId: null });
  prog('');
}
