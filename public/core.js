// Core: Firebase connection, auth, live data sync, permissions and shared helpers.
import {
  initializeApp, getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
  createUserWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, CACHE_SIZE_UNLIMITED,
  collection, doc, getDoc, getDocsFromCache, onSnapshot, query, where, writeBatch, serverTimestamp,
  Timestamp, connectAuthEmulator, connectFirestoreEmulator, deleteApp, inMemoryPersistence, setPersistence,
} from './fb.js';
import { firebaseConfig, LOGIN_DOMAIN } from './firebase-config.js';
import { t } from './i18n.js';

export const configured = !String(firebaseConfig.apiKey || '').includes('PASTE');
const useEmu = new URLSearchParams(location.search).has('emu');

export let app, auth, db;
if (configured || useEmu) {
  app = initializeApp(useEmu ? { apiKey: 'demo-key', projectId: 'demo-teamflow', authDomain: 'demo-teamflow.firebaseapp.com', appId: 'demo' } : firebaseConfig);
  auth = getAuth(app);
  let cache;
  try { cache = persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: CACHE_SIZE_UNLIMITED }); } catch { cache = undefined; }
  db = initializeFirestore(app, cache ? { localCache: cache } : {});
  if (useEmu) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}

// ------------------------------------------------------------------ state
export const COLLECTIONS = ['members', 'teams', 'projects', 'tasks', 'comments', 'timelogs', 'timeoff', 'shifts'];
export const S = {
  user: null,       // Firebase auth user
  me: null,         // members doc of the signed-in person
  ready: false,
  data: Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()])),
  loaded: new Set(),
};
const listeners = new Set();
export const onData = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let notifyTimer = null;
function notify() {
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }), 30);
}

// Plain arrays of live (not deleted) rows
export const rows = (c) => [...S.data[c].values()].filter((r) => !r.del);
export const byId = (c, id) => (id ? S.data[c].get(id) : null);
export const members = () => rows('members').sort((a, b) => a.name.localeCompare(b.name));
export const activeMembers = () => members().filter((m) => m.active !== false);
export const teams = () => rows('teams').sort((a, b) => a.name.localeCompare(b.name));
export const projects = () => rows('projects');
// tasks a Member proposed stay out of every list until a Leader/Supervisor approves them
export const isApproved = (x) => !x.approval || x.approval === 'approved';
const liveTasks = () => {
  const live = new Set(projects().map((p) => p.id));
  return rows('tasks').filter((x) => live.has(x.projectId));
};
export const tasks = () => liveTasks().filter(isApproved);
// pending (and rejected) task requests this person should see
export const taskRequests = () => liveTasks().filter((x) => !isApproved(x)
  && (x.createdBy === S.me?.id || (x.approval === 'pending' && canManageTask(x))));

// ------------------------------------------------------------------ sync (delta: only changed docs are read)
let unsubs = [];
function toPlain(snap) {
  const o = snap.data({ serverTimestamps: 'estimate' });
  for (const k in o) if (o[k] instanceof Timestamp) o[k] = o[k].toMillis();
  o.id = snap.id;
  return o;
}
async function startSync(full = false) {
  stopSync();
  await Promise.all(COLLECTIONS.map(async (c) => {
    const col = collection(db, c);
    let since = 0;
    if (!full) {
      try {
        const cached = await getDocsFromCache(col);
        cached.forEach((s) => { const r = toPlain(s); S.data[c].set(r.id, r); if ((r.u || 0) > since) since = r.u; });
      } catch { /* no cache (private window): do a full read */ }
    }
    if (full) S.data[c].clear();
    // look back 5 minutes to be safe with clock skew and late server timestamps
    const from = since ? Timestamp.fromMillis(Math.max(0, since - 5 * 60e3)) : Timestamp.fromMillis(0);
    return new Promise((resolve) => {
      let first = true;
      const un = onSnapshot(query(col, where('u', '>', from)), (snap) => {
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'removed' && !snap.metadata.fromCache) return; // left the query window: keep it
          const r = toPlain(ch.doc);
          S.data[c].set(r.id, r);
        });
        if (first) { first = false; S.loaded.add(c); resolve(); }
        refreshMe();
        notify();
      }, (err) => {
        console.error('sync', c, err);
        if (first) { first = false; resolve(); }
        if (err.code === 'permission-denied') toast(t('You no longer have access. Please sign in again.'), true);
      });
      unsubs.push(un);
    });
  }));
}
function stopSync() { unsubs.forEach((u) => u()); unsubs = []; }
export async function reloadAll() { await startSync(true); notify(); }

function refreshMe() {
  if (!S.account) return;
  const m = S.data.members.get(S.account.memberId);
  if (m) S.me = m;
}

// ------------------------------------------------------------------ auth
export const loginEmail = (username, n = 0) => `${username}${n ? '.r' + n : ''}@${LOGIN_DOMAIN}`;
export const normUser = (s) => String(s || '').trim().toLowerCase();
export const USER_RE = /^[a-z0-9._-]{3,30}$/;

export function watchAuth(cb) {
  if (!auth) { cb('unconfigured'); return; }
  onAuthStateChanged(auth, async (user) => {
    if (S.bootstrapping) return;
    S.user = user;
    if (!user) { stopSync(); S.me = null; S.account = null; COLLECTIONS.forEach((c) => S.data[c].clear()); S.loaded.clear(); cb('signedout'); return; }
    try {
      const acc = await getDoc(doc(db, 'accounts', user.uid));
      if (!acc.exists() || acc.data().active !== true) { cb('noaccess'); await signOut(auth); return; }
      S.account = { uid: user.uid, ...acc.data() };
      // if the database was reset (setup done again), drop the browser's old cached copy
      let full = false;
      try {
        const cfg = await getDoc(doc(db, 'config', 'app'));
        const mark = String(cfg.data()?.createdAt?.toMillis?.() || cfg.data()?.leaderUid || '');
        if (localStorage.getItem('tf_setup') !== mark) { full = true; localStorage.setItem('tf_setup', mark); }
      } catch { /* ignore */ }
      await startSync(full);
      refreshMe();
      if (!S.me) { cb('noaccess'); await signOut(auth); return; }
      cb('ready');
    } catch (e) {
      console.error(e);
      cb('error', e);
    }
  });
}
export async function isSetupDone() {
  const s = await getDoc(doc(db, 'config', 'app'));
  return s.exists();
}
export async function login(username, password) {
  const u = normUser(username);
  if (!u) throw new Error(t('Enter your login ID.'));
  const l = await getDoc(doc(db, 'logins', u));
  if (!l.exists()) throw new Error(t('Wrong login ID or password.'));
  try {
    await signInWithEmailAndPassword(auth, l.data().email, password);
  } catch (e) {
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(e.code)) throw new Error(t('Wrong login ID or password.'));
    if (e.code === 'auth/too-many-requests') throw new Error(t('Too many attempts. Wait a few minutes and try again.'));
    throw e;
  }
}
export const logout = () => signOut(auth);

export async function changePassword(current, next) {
  if (String(next).length < 6) throw new Error(t('Password must be at least 6 characters.'));
  const cred = EmailAuthProvider.credential(auth.currentUser.email, current);
  try { await reauthenticateWithCredential(auth.currentUser, cred); } catch { throw new Error(t('Your current password is not correct.')); }
  await updatePassword(auth.currentUser, next);
}

// Create a Firebase Auth user WITHOUT signing the current Leader/Supervisor out (uses a second app instance).
async function createAuthUser(email, password) {
  const sec = initializeApp(app.options, 'creator-' + Date.now() + Math.random());
  const secAuth = getAuth(sec);
  try {
    await setPersistence(secAuth, inMemoryPersistence);
    if (useEmu) connectAuthEmulator(secAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
    const cred = await createUserWithEmailAndPassword(secAuth, email, password);
    const uid = cred.user.uid;
    await signOut(secAuth);
    return uid;
  } catch (e) {
    if (e.code === 'auth/email-already-in-use') throw new Error(t('That login ID is already taken.'));
    if (e.code === 'auth/weak-password') throw new Error(t('Password must be at least 6 characters.'));
    throw e;
  } finally {
    deleteApp(sec).catch(() => {});
  }
}

const newId = (c) => doc(collection(db, c)).id;
const stamp = (o) => ({ ...o, u: serverTimestamp() });

// First run: the person who opens the app first creates the Leader account.
export async function setupFirstLeader({ name, username, password }) {
  username = normUser(username);
  if (!USER_RE.test(username)) throw new Error(t('Login ID: 3-30 characters, letters, numbers, dot, dash or underscore.'));
  if (String(password).length < 6) throw new Error(t('Password must be at least 6 characters.'));
  const email = loginEmail(username);
  S.bootstrapping = true;
  const cred = await createUserWithEmailAndPassword(auth, email, password).catch((e) => {
    if (e.code === 'auth/email-already-in-use') return signInWithEmailAndPassword(auth, email, password);
    throw e;
  });
  const uid = cred.user.uid;
  const mid = newId('members');
  const b = writeBatch(db);
  b.set(doc(db, 'config', 'app'), { setupDone: true, leaderUid: uid, createdAt: serverTimestamp() });
  b.set(doc(db, 'accounts', uid), { memberId: mid, role: 'leader', teamId: null, active: true });
  b.set(doc(db, 'members', mid), stamp({ name: name.trim() || username, username, role: 'leader', teamId: null, title: 'Team Leader', skills: '', weeklyHours: 40, active: true, uid, createdAt: Date.now() }));
  b.set(doc(db, 'logins', username), { email, memberId: mid });
  await b.commit();
  // reload account now that it exists
  location.reload();
}

// Leader/Supervisor creates a login ID for a new or existing member
export async function createMemberLogin(fields, password, existingMemberId = null) {
  const username = normUser(fields.username);
  if (!USER_RE.test(username)) throw new Error(t('Login ID: 3-30 characters, letters, numbers, dot, dash or underscore.'));
  const taken = await getDoc(doc(db, 'logins', username));
  if (taken.exists()) throw new Error(t('That login ID is already taken.'));
  const email = loginEmail(username);
  const uid = await createAuthUser(email, password);
  const mid = existingMemberId || newId('members');
  const prof = {
    name: fields.name, username, role: fields.role || 'member', teamId: fields.teamId || null,
    title: fields.title || '', skills: fields.skills || '', weeklyHours: Number(fields.weeklyHours) || 40,
    active: true, uid, createdAt: Date.now(), sample: !!fields.sample,
  };
  const b = writeBatch(db);
  b.set(doc(db, 'members', mid), stamp(prof), { merge: true });
  b.set(doc(db, 'accounts', uid), { memberId: mid, role: prof.role, teamId: prof.teamId, active: true });
  b.set(doc(db, 'logins', username), { email, memberId: mid });
  await b.commit();
  return mid;
}

// Update a member profile (role/team changes are mirrored to their sign-in account)
export async function updateMember(m, changes) {
  const b = writeBatch(db);
  b.update(doc(db, 'members', m.id), stamp(changes));
  if (m.uid && ('role' in changes || 'teamId' in changes || 'active' in changes)) {
    const next = { ...m, ...changes };
    b.set(doc(db, 'accounts', m.uid), { memberId: m.id, role: next.role, teamId: next.teamId || null, active: next.active !== false });
  }
  await b.commit();
}

// Reset a member's password: a fresh sign-in is created and the old one is switched off.
export async function resetMemberPassword(m, password) {
  if (String(password).length < 6) throw new Error(t('Password must be at least 6 characters.'));
  const n = (m.resetCount || 0) + 1;
  const email = loginEmail(m.username, n);
  const uid = await createAuthUser(email, password);
  const b = writeBatch(db);
  if (m.uid) b.set(doc(db, 'accounts', m.uid), { memberId: m.id, role: m.role, teamId: m.teamId || null, active: false });
  b.set(doc(db, 'accounts', uid), { memberId: m.id, role: m.role, teamId: m.teamId || null, active: m.active !== false });
  b.update(doc(db, 'members', m.id), stamp({ uid, resetCount: n }));
  b.set(doc(db, 'logins', m.username), { email, memberId: m.id });
  await b.commit();
}

// ------------------------------------------------------------------ generic writes
export async function save(c, id, data, { merge = true } = {}) {
  const ref = id ? doc(db, c, id) : doc(collection(db, c));
  const b = writeBatch(db);
  b.set(ref, stamp(data), { merge });
  await b.commit();
  return ref.id;
}
export const remove = (c, id) => save(c, id, { del: true });
export function batch() {
  const b = writeBatch(db);
  return {
    set(c, id, data) { const ref = id ? doc(db, c, id) : doc(collection(db, c)); b.set(ref, stamp(data), { merge: true }); return ref.id; },
    newId: (c) => newId(c),
    commit: () => b.commit(),
  };
}
export { serverTimestamp };

// ------------------------------------------------------------------ permissions
export const role = () => S.me?.role || 'member';
export const isLeader = () => role() === 'leader';
export const isSup = () => role() === 'supervisor';
export const isManager = () => isLeader() || isSup();
export const myTeam = () => S.me?.teamId || null;
// can this person manage things belonging to team X?
export const canManageTeam = (teamId) => isLeader() || (isSup() && !!myTeam() && teamId === myTeam());
export const canManageProject = (p) => !!p && canManageTeam(p.teamId);
export const canManageTask = (tk) => !!tk && canManageTeam(tk.teamId);
export const canUpdateTaskStatus = (tk) => canManageTask(tk) || (tk && isApproved(tk) && tk.assigneeId === S.me?.id);
// a Member may propose tasks in projects that belong to their own team
export const canProposeTask = (p) => !!p && !!myTeam() && p.teamId === myTeam() && p.status !== 'completed';
export const canManageMember = (m) => isLeader() || (isSup() && m.role === 'member' && (!m.teamId || m.teamId === myTeam()));
// people a manager may assign work to
export const assignable = () => activeMembers().filter((m) => isLeader() || m.teamId === myTeam() || m.id === S.me?.id);

// ------------------------------------------------------------------ dates
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const startOfWeek = (s) => { const d = parse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return ymd(d); };
export const endOfWeek = (s) => addDays(startOfWeek(s), 6);
export const startOfMonth = (s) => s.slice(0, 8) + '01';
export const endOfMonth = (s) => { const d = parse(s); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const isWeekend = (s) => { const g = parse(s).getDay(); return g === 0 || g === 6; };
export function workdays(a, b) { let n = 0; for (let s = a; s <= b; s = addDays(s, 1)) if (!isWeekend(s)) n++; return n; }

// ------------------------------------------------------------------ task logic
export const isDone = (tk) => tk.status === 'done';
export const isOverdue = (tk) => !isDone(tk) && !!tk.dueDate && tk.dueDate < today();
export const finishedLate = (tk) => isDone(tk) && tk.dueDate && tk.completedAt && tk.completedAt > tk.dueDate;
export const missedDeadline = (tk) => isOverdue(tk) || finishedLate(tk);
export const daysLate = (tk) => (isOverdue(tk) ? diffDays(tk.dueDate, today()) : finishedLate(tk) ? diffDays(tk.dueDate, tk.completedAt) : 0);
export function loggedHours(taskId) {
  let h = 0; rows('timelogs').forEach((l) => { if (l.taskId === taskId) h += Number(l.hours) || 0; }); return h;
}
export function comments(taskId) {
  return rows('comments').filter((c) => c.taskId === taskId).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
export function projectProgress(pid) {
  const ts = tasks().filter((x) => x.projectId === pid);
  if (!ts.length) return 0;
  return Math.round(ts.reduce((s, x) => s + (isDone(x) ? 100 : Number(x.progress) || 0), 0) / ts.length);
}

// time off that is approved and overlaps a day
export function offOn(memberId, day) {
  return rows('timeoff').find((r) => r.memberId === memberId && r.status === 'approved' && r.start <= day && r.end >= day);
}

// planned hours of open tasks for a person within [a, b] (remaining estimate spread evenly over working days)
export function plannedHours(memberId, a, b) {
  let h = 0; const td = today();
  tasks().forEach((tk) => {
    if (tk.assigneeId !== memberId || isDone(tk)) return;
    const remain = (Number(tk.estHours) || 0) * (1 - (Number(tk.progress) || 0) / 100);
    if (remain <= 0) return;
    let s = tk.startDate || tk.dueDate || td, e = tk.dueDate || tk.startDate || td;
    if (s < td) s = td;            // what is left is done from today on
    if (e < td) e = addDays(td, 4); // overdue work lands in the coming days
    if (e < s) e = s;
    const days = Math.max(1, workdays(s, e));
    const lo = s > a ? s : a, hi = e < b ? e : b;
    if (lo > hi) return;
    h += remain * (workdays(lo, hi) / days);
  });
  return h;
}

// ------------------------------------------------------------------ small UI helpers shared everywhere
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function toast(msg, error = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), error ? 5000 : 2500);
}
export function errMsg(e) {
  if (!e) return '';
  if (e.code === 'permission-denied') return t('You do not have permission to do this.');
  if (e.code === 'unavailable') return t('No connection. Your change will be saved when you are back online.');
  return e.message || String(e);
}
