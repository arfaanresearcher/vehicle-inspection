// Data layer: Google Firebase (Auth + Firestore) when configured, otherwise a demo store in this browser.
import { FIREBASE_CONFIG } from './config.js?v=202612081556';
import { newId } from './checklist.js?v=202612081556';
import { lang } from './i18n.js?v=202612081556';

export const DB = { insp: {}, appr: {}, profiles: {}, pins: {}, branches: {}, parts: {}, suppliers: {}, pos: {}, moves: [], settings: { workshop: 'Fahas Pro Workshop', phone: '', cur: 'AED' } };
export const PH = {};
let fb = null, auth = null, fs = null, me = null;
const subs = [], unsubs = [];
export const onChange = f => subs.push(f);
let et = null;
const emit = () => { clearTimeout(et); et = setTimeout(() => subs.forEach(f => f()), 60); };
export const isDemo = () => !fs;
export const getMe = () => me;

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } },
};
export const local = LS;
// Current workshop (branch). Admins switch between workshops; everyone else works in the one they are assigned to.
let BR = LS.get('fp_branch', 'main') || 'main', MAIN = {}, BRDOC = {};
export const branch = () => BR;
export const branchName = id => ((DB.branches[id || BR] || {}).name) || (id === 'main' || (!id && BR === 'main') ? (MAIN.workshop || DB.settings.workshop) : '') || 'Workshop';
export function setBranch(id) { BR = id || 'main'; LS.set('fp_branch', BR); }
const dbKey = () => BR === 'main' ? 'fp_db' : 'fp_db_' + BR;
const clean = o => JSON.parse(JSON.stringify(o)); // Firestore rejects undefined values
const col = n => fs.collection(n);
const friendly = e => {
  const c = (e && e.code) || '';
  const ar = lang() === 'ar';
  const M = {
    'auth/invalid-credential': ['Wrong email or password.', 'البريد أو كلمة المرور غير صحيحة.'],
    'auth/wrong-password': ['Wrong email or password.', 'البريد أو كلمة المرور غير صحيحة.'],
    'auth/user-not-found': ['No account with this email.', 'لا يوجد حساب بهذا البريد.'],
    'auth/email-already-in-use': ['An account with this email already exists. Sign in instead.', 'يوجد حساب بهذا البريد. سجّل الدخول.'],
    'auth/weak-password': ['Password needs at least 6 characters.', 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.'],
    'auth/invalid-email': ['That email address is not valid.', 'البريد الإلكتروني غير صالح.'],
    'auth/too-many-requests': ['Too many attempts. Wait a minute and try again.', 'محاولات كثيرة. انتظر دقيقة ثم حاول.'],
    'auth/requires-recent-login': ['Sign out and in again, then change the password.', 'سجّل الخروج ثم الدخول مرة أخرى، ثم غيّر كلمة المرور.'],
    'permission-denied': ['You do not have permission for this.', 'ليس لديك صلاحية لهذا الإجراء.'],
  };
  const m = M[c]; const err = new Error(m ? m[ar ? 1 : 0] : (e && e.message) || 'Error'); err.code = c; return err;
};
const wrap = fn => async (...a) => { try { return await fn(...a); } catch (e) { throw friendly(e); } };

/* ---------- auth ---------- */
export async function init() {
  if (FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && window.firebase) {
    fb = window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(FIREBASE_CONFIG);
    auth = fb.auth(); fs = fb.firestore();
    try { fs.enablePersistence({ synchronizeTabs: true }).catch(() => { }); } catch (e) { }
  }
  return fs ? 'firebase' : 'demo';
}
const profileOf = (id, d) => ({ branchId: d.branchId || 'main', id, name: d.name || d.email || 'User', email: d.email || '', role: d.role || 'technician', status: d.status || 'active', phone: d.phone || '', empId: d.empId || '', specialty: d.specialty || '', branch: d.branch || '', loginId: d.loginId || '', pinLogin: !!d.pinLogin, replacedBy: d.replacedBy || '', requestedAt: d.requestedAt || d.createdAt || null });
async function loadMe(u) {
  const s = await col('users').doc(u.uid).get();
  if (!s.exists) { me = { id: u.uid, email: u.email, name: u.displayName || u.email.split('@')[0], role: 'technician', status: 'none' }; return me; }
  me = { ...profileOf(u.uid, s.data()), email: u.email };
  return me;
}
// True once the workshop has its first admin.
export async function hasAdmin() {
  if (!fs) return true;
  col('settings').doc('main').get().then(s => { if (s.exists) DB.settings = { ...DB.settings, ...s.data(), _loaded: true }; }).catch(() => { });
  col('branches').get().then(s => { DB.branches = toMap(s); }).catch(() => { });
  try { return (await col('meta').doc('bootstrap').get()).exists; } catch (e) { return true; }
}
export async function session() {
  if (!fs) { me = LS.get('fp_demo_user', null); return me; }
  const u = await new Promise(res => { const off = auth.onAuthStateChanged(x => { off(); res(x); }); });
  return u ? loadMe(u) : null;
}
export const signIn = wrap(async (email, pw) => {
  if (!fs) { me = { id: 'demo-user', email, name: email.split('@')[0] || 'Demo', role: 'admin', status: 'active' }; LS.set('fp_demo_user', me); return me; }
  const r = await auth.signInWithEmailAndPassword(email, pw); return loadMe(r.user);
});
// Register a technician or manager. The account waits for approval.
export const signUp = wrap(async (email, pw, p) => {
  if (!fs) return signIn(email, pw);
  const r = await auth.createUserWithEmailAndPassword(email, pw);
  if (p.name) await r.user.updateProfile({ displayName: p.name }).catch(() => { });
  const role = p.role === 'manager' ? 'manager' : 'technician';
  await col('users').doc(r.user.uid).set(clean({ name: p.name, email, role, status: 'pending', phone: p.phone || '', empId: p.empId || '', specialty: p.specialty || '', branch: p.branch || '', branchId: p.branchId || 'main', requestedAt: Date.now(), createdAt: Date.now() }));
  return loadMe(r.user);
});
// PIN sign-in: staff added by an admin sign in with a link (their login ID) and a 6-digit PIN.
const STAFF_DOMAIN = 'staff.fahaspro.app';
export const pinEmail = id => `${String(id).toLowerCase()}@${STAFF_DOMAIN}`;
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
export const signInPin = wrap(async (loginId, pin) => signIn(pinEmail(loginId), pin));
export const phoneKey = ph => { const r = String(ph || '').trim(); let d = r.replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); return d; };
// Find the sign-in for a mobile number. Returns { loginId, n } or null.
export async function findLogin(phone) {
  const k = phoneKey(phone); if (!k) return null;
  if (!fs) { const p = Object.values({ ...LS.get('fp_demo_users', {}), ...DB.profiles }).find(x => x.pinLogin && phoneKey(x.phone) === k && x.status === 'active'); return p ? { loginId: p.loginId, n: String(p.name).split(' ')[0] } : null; }
  try { const s = await col('logins').doc(k).get(); return s.exists ? s.data() : null; } catch (e) { return null; }
}
// Admin adds a technician or manager. Returns the login ID and PIN to send them; the PIN is not stored.
export const addStaff = wrap(async p => {
  const role = p.role === 'manager' ? 'manager' : 'technician';
  const pd = String(p.phone || '').replace(/\D/g, '').slice(-9), loginId = (pd ? 's' + pd + '-' : 'trial-') + Math.random().toString(36).slice(2, pd ? 6 : 8);
  const pin = String(100000 + rnd(900000));
  const prof = clean({ name: p.name, email: pinEmail(loginId), role, phone: p.phone || '', empId: p.empId || '', specialty: p.specialty || '', branch: p.branch || '', loginId, pinLogin: true, branchId: p.branchId || BR, addedBy: me && me.id, requestedAt: Date.now(), createdAt: Date.now() });
  if (!fs) { const id = 'demo-' + loginId; DB.profiles[id] = { id, ...prof, status: 'active' }; DB.pins[id] = { pin, loginId }; saveDemoUsers(); emit(); return { id, loginId, pin }; }
  // A second Firebase app creates the account so the admin stays signed in.
  const sec = window.firebase.apps.find(a => a.name === 'staff') || window.firebase.initializeApp(FIREBASE_CONFIG, 'staff');
  const sa = sec.auth();
  try { await sa.setPersistence(window.firebase.auth.Auth.Persistence.NONE); } catch (e) { }
  const r = await sa.createUserWithEmailAndPassword(prof.email, pin);
  await r.user.updateProfile({ displayName: p.name }).catch(() => { });
  await sec.firestore().collection('users').doc(r.user.uid).set({ ...prof, status: 'pending' });
  await sa.signOut().catch(() => { });
  await col('users').doc(r.user.uid).update({ status: 'active', approvedBy: me.id, approvedAt: Date.now() });
  // Admin-only copy so admins can look the PIN up later (needs the "pins" rule).
  DB.pins[r.user.uid] = { pin, loginId };
  await col('pins').doc(r.user.uid).set({ pin, loginId, by: me.id, at: Date.now() }).catch(() => { });
  // Mobile number → login ID, so staff can sign in with their number and PIN (needs the "logins" rule).
  if (pd) await col('logins').doc(phoneKey(p.phone)).set({ loginId, n: String(p.name || '').split(' ')[0] }).catch(() => { });
  return { id: r.user.uid, loginId, pin };
});
// New PIN: there is no server to change a password, so a fresh sign-in is made and the old one is switched off.
export const resetStaffPin = wrap(async id => {
  const o = DB.profiles[id]; if (!o) throw new Error('Not found');
  const r = await addStaff({ ...o });
  await updateUser(r.id, { role: o.role });
  await updateUser(id, { status: 'disabled', replacedBy: r.id });
  return r;
});
// First-time setup: creates the admin account and the workshop details.
export const setupWorkshop = wrap(async (email, pw, p) => {
  if (!fs) { await signIn(email, pw); await saveSettings({ workshop: p.workshop, phone: p.wphone || '', cur: p.cur || 'AED' }); return me; }
  if (await hasAdmin()) { const e = new Error(lang() === 'ar' ? 'تم إعداد الورشة بالفعل. سجّل الدخول أو أنشئ حسابًا.' : 'This workshop is already set up. Sign in or create an account.'); throw e; }
  const r = await auth.createUserWithEmailAndPassword(email, pw);
  if (p.name) await r.user.updateProfile({ displayName: p.name }).catch(() => { });
  const b = fs.batch();
  b.set(col('users').doc(r.user.uid), clean({ name: p.name, email, role: 'admin', status: 'active', phone: p.phone || '', createdAt: Date.now() }));
  b.set(col('meta').doc('bootstrap'), { by: r.user.uid, at: Date.now() });
  await b.commit();
  await col('settings').doc('main').set(clean({ workshop: p.workshop, phone: p.wphone || '', cur: p.cur || 'AED' }), { merge: true });
  await col('branches').doc('main').set(clean({ name: p.workshop, phone: p.wphone || '', cur: p.cur || 'AED', createdAt: Date.now() }), { merge: true }).catch(() => { });
  return loadMe(r.user);
});
// Live updates to my own account (approval, role change).
export function watchMe(cb) {
  if (!fs || !me) return () => { };
  return col('users').doc(me.id).onSnapshot(s => { if (!s.exists) return; me = { ...profileOf(me.id, s.data()), email: me.email }; cb(me); }, () => { });
}
export const updateProfile = wrap(async p => {
  const d = clean({ name: p.name, phone: p.phone || '', specialty: p.specialty || '', branch: p.branch || '', empId: p.empId || '' });
  if (fs) await col('users').doc(me.id).update(d);
  me = { ...me, ...d }; if (!fs) { LS.set('fp_demo_user', me); DB.profiles[me.id] = { ...DB.profiles[me.id], ...d }; emit(); }
});
export const resetPw = wrap(async email => { if (fs) await auth.sendPasswordResetEmail(email); });
export const updatePw = wrap(async pw => { if (fs) await auth.currentUser.updatePassword(pw); });
export async function signOut() { unsubs.splice(0).forEach(f => f()); if (fs) await auth.signOut(); LS.del('fp_demo_user'); me = null; }
export function setDemoRole(role) { if (me && !fs) { me.role = role; me.status = 'active'; LS.set('fp_demo_user', me); DB.profiles[me.id] = { ...DB.profiles[me.id], id: me.id, name: me.name, role, status: 'active' }; } }

/* ---------- loading & live updates ---------- */
const saveDemo = () => { const { insp, appr, parts, suppliers, pos, moves, settings } = DB; LS.set(dbKey(), { insp, appr, parts, suppliers, pos, moves, settings }); LS.set('fp_branches', DB.branches); };
const toMap = s => Object.fromEntries(s.docs.map(d => [d.id, { ...d.data(), id: d.id }]));
export async function start() {
  if (!fs) {
    DB.branches = LS.get('fp_branches', null) || { main: { id: 'main', name: 'Fahas Pro Workshop', createdAt: Date.now() } };
    if (me.role !== 'admin') BR = (me.branchId && DB.branches[me.branchId]) ? me.branchId : 'main';
    if (!DB.branches[BR]) BR = 'main';
    const saved = LS.get(dbKey(), null);
    Object.assign(DB, { insp: {}, appr: {}, parts: {}, suppliers: {}, pos: {}, moves: [], settings: { workshop: DB.branches[BR].name, phone: '', cur: 'AED' } }, saved || (BR === 'main' ? seed() : {}));
    applyBranchConfig();
    Object.assign(PH, LS.get('fp_ph', {}));
    DB.profiles = { ...LS.get('fp_demo_users', demoUsers()), [me.id]: { id: me.id, name: me.name, email: me.email, role: me.role, status: 'active' } };
    if (!saved) saveDemo();
    emit(); return;
  }
  unsubs.splice(0).forEach(f => f());
  const mgr = me.role === 'manager' || me.role === 'admin';
  if (me.role === 'admin') { try { await ensureBranches(); } catch (e) { console.warn('workshops setup', e); } }
  else BR = me.branchId || 'main';
  Object.assign(DB, { insp: {}, appr: {}, parts: {}, suppliers: {}, pos: {}, moves: [] });
  const inBr = c => col(c).where('branchId', '==', BR);
  const L = (q, fn) => new Promise(res => { let first = true; unsubs.push(q.onSnapshot(s => { fn(s); emit(); if (first) { first = false; res(); } }, () => { if (first) { first = false; res(); } })); });
  await Promise.all([
    L(mgr ? inBr('inspections') : col('inspections').where('techId', '==', me.id), s => { DB.insp = toMap(s); }),
    L(mgr ? inBr('approvals') : col('approvals').where('techId', '==', me.id), s => { DB.appr = toMap(s); }),
    L(col('branches'), s => { DB.branches = toMap(s); BRDOC = DB.branches[BR] || {}; mergeSettings(); }),
    L(col('users'), s => { DB.profiles = Object.fromEntries(s.docs.map(d => [d.id, profileOf(d.id, d.data())])); }),
    L(inBr('parts'), s => { DB.parts = toMap(s); }),
    L(inBr('suppliers'), s => { DB.suppliers = toMap(s); }),
    L(inBr('pos'), s => { DB.pos = toMap(s); }),
    L(inBr('moves'), s => { DB.moves = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => b.at - a.at).slice(0, 300); }),
    L(col('settings').doc('main'), s => { MAIN = s.exists ? s.data() : {}; mergeSettings(); }),
    ...(me.role === 'admin' ? [L(col('pins'), s => { DB.pins = toMap(s); })] : []),
  ]);
  emit();
}

// Workshop details and its checklist/inventory setup = company defaults + this workshop's own settings.
function mergeSettings() { DB.settings = { workshop: 'Fahas Pro Workshop', phone: '', cur: 'AED', ...MAIN, ...BRDOC, workshop: BRDOC.name || MAIN.workshop || 'Fahas Pro Workshop' }; applyBranchConfig(); }
let cfgHook = null;
export const onConfig = f => { cfgHook = f; };
function applyBranchConfig() { if (cfgHook) cfgHook(DB.settings); }
// First admin visit after the upgrade: make the first workshop and tag existing records with it.
async function ensureBranches() {
  const bs = await col('branches').get();
  if (bs.empty) {
    const m = (await col('settings').doc('main').get()).data() || {};
    await col('branches').doc('main').set(clean({ name: m.workshop || 'Fahas Pro Workshop', phone: m.phone || '', cur: m.cur || 'AED', createdAt: Date.now() }));
  }
  if (!(await col('meta').doc('branches').get()).exists) {
    for (const c of ['inspections', 'approvals', 'parts', 'suppliers', 'pos', 'moves']) {
      const snap = await col(c).get(); let b = fs.batch(), n = 0;
      for (const d of snap.docs) { if (d.data().branchId) continue; b.update(d.ref, { branchId: 'main' }); if (++n % 400 === 0) { await b.commit(); b = fs.batch(); } }
      if (n % 400) await b.commit();
    }
    await col('meta').doc('branches').set({ at: Date.now(), by: me.id });
  }
  const all = (await col('branches').get()).docs.map(d => d.id);
  if (!all.includes(BR)) BR = 'main';
}
export const saveBranch = wrap(async b => {
  const isNew = !b.id; if (isNew) b.id = newId().replace(/-/g, '').slice(0, 12);
  const d = clean({ name: b.name, phone: b.phone || '', address: b.address || '', trn: b.trn || '', cur: b.cur || 'AED', validDays: +b.validDays || 14, ...(isNew ? { createdAt: Date.now() } : {}) });
  if (fs) await col('branches').doc(b.id).set(d, { merge: true });
  else { DB.branches[b.id] = { ...(DB.branches[b.id] || {}), ...d, id: b.id }; if (b.id === BR) DB.settings = { ...DB.settings, ...d, workshop: d.name }; saveDemo(); emit(); }
  return b;
});
export const deleteBranch = wrap(async id => { if (id === 'main') throw new Error('The first workshop cannot be deleted'); if (fs) await col('branches').doc(id).delete(); else { delete DB.branches[id]; LS.del('fp_db_' + id); saveDemo(); emit(); } });

/* ---------- inspections ---------- */
export async function syncDraft(x) {
  if (!fs) { DB.insp[x.id] = { ...x, updatedAt: Date.now() }; saveDemo(); return; }
  await col('inspections').doc(x.id).set(clean({ ...x, branchId: x.branchId || BR, updatedAt: Date.now() }));
}
export const saveInspection = wrap(async (x, photos) => {
  if (!fs) {
    DB.insp[x.id] = { ...x, updatedAt: Date.now() };
    Object.entries(photos || {}).forEach(([k, d]) => PH[x.id + '__' + k] = d);
    saveDemo(); LS.set('fp_ph', PH); emit(); return;
  }
  for (const [k, d] of Object.entries(photos || {})) { await col('photos').doc(x.id + '__' + k).set({ inspectionId: x.id, techId: x.techId, data: d }); PH[x.id + '__' + k] = d; }
  await col('inspections').doc(x.id).set(clean({ ...x, branchId: x.branchId || BR, updatedAt: Date.now() }));
});
export async function getPhoto(key) {
  if (key in PH) return PH[key]; if (!fs) return null;
  try { const s = await col('photos').doc(key).get(); PH[key] = s.exists ? s.data().data : null; } catch (e) { PH[key] = null; }
  return PH[key];
}
const move = (tx, partId, qty, kind, ref) => tx.set(col('moves').doc(), { partId, qty, kind, ref: ref || '', by: me.id, at: Date.now(), branchId: BR });
export const decide = wrap(async (id, rev, decision, comment, est, parts, est3 = {}, validUntil = null) => {
  if (fs) {
    await fs.runTransaction(async tx => {
      const aRef = col('approvals').doc(id), a = await tx.get(aRef);
      if (a.exists && a.data().decision === 'approved') throw new Error(lang() === 'ar' ? 'هذا الفحص معتمد بالفعل' : 'This inspection is already approved');
      const insp = DB.insp[id] || {};
      const pRefs = decision === 'approved' ? parts.map(l => col('parts').doc(l.part_id)) : [];
      const pSnaps = []; for (const r of pRefs) pSnaps.push(await tx.get(r));
      tx.set(aRef, clean({ id, rev, decision, comment, est, est3, validUntil, parts: decision === 'approved' ? parts : [], by: me.id, at: Date.now(), completedAt: null, techId: insp.techId || null, branchId: insp.branchId || BR }));
      pSnaps.forEach((s, i) => { if (!s.exists) return; const l = parts[i]; tx.update(pRefs[i], { reserved: (+s.data().reserved || 0) + +l.qty }); move(tx, l.part_id, +l.qty, 'reserve', id); });
    });
    return;
  }
  DB.appr[id] = { id, rev, decision, comment, est, est3, validUntil, parts: decision === 'approved' ? parts : [], by: me.id, at: Date.now(), completedAt: null };
  if (decision === 'approved') parts.forEach(l => { const p = DB.parts[l.part_id]; if (p) { p.reserved += +l.qty; DB.moves.unshift({ id: newId(), partId: p.id, qty: +l.qty, kind: 'reserve', ref: id, by: me.id, at: Date.now() }); } });
  saveDemo(); emit();
});
export const completeJob = wrap(async id => {
  if (fs) {
    await fs.runTransaction(async tx => {
      const aRef = col('approvals').doc(id), a = await tx.get(aRef);
      if (!a.exists || a.data().decision !== 'approved' || a.data().completedAt) throw new Error(lang() === 'ar' ? 'لا يمكن إنهاء هذه المهمة' : 'This job cannot be completed');
      const parts = a.data().parts || [], refs = parts.map(l => col('parts').doc(l.part_id)), snaps = [];
      for (const r of refs) snaps.push(await tx.get(r));
      snaps.forEach((s, i) => { if (!s.exists) return; const l = parts[i], d = s.data(); tx.update(refs[i], { reserved: Math.max(0, (+d.reserved || 0) - l.qty), qty: (+d.qty || 0) - l.qty }); move(tx, l.part_id, +l.qty, 'out', id); });
      tx.update(aRef, { completedAt: Date.now() });
    });
    return;
  }
  const a = DB.appr[id]; if (!a || a.completedAt) return;
  a.parts.forEach(l => { const p = DB.parts[l.part_id]; if (p) { p.reserved = Math.max(0, p.reserved - l.qty); p.qty -= +l.qty; DB.moves.unshift({ id: newId(), partId: p.id, qty: +l.qty, kind: 'out', ref: id, by: me.id, at: Date.now() }); } });
  a.completedAt = Date.now(); saveDemo(); emit();
});

/* ---------- inventory ---------- */
const partFields = p => clean({ name: p.name, sku: p.sku || '', category: p.category || 'part', unit: p.unit || 'pc', min: +p.min || 0, defQty: +p.defQty || 1, cost: +p.cost || 0, price: +p.price || 0, supplierId: p.supplierId || null, links: p.links || [], location: p.location || '' });
export const savePart = wrap(async (p, initialQty) => {
  const isNew = !p.id; if (isNew) p.id = newId();
  if (fs) {
    const ref = col('parts').doc(p.id);
    if (isNew) { const b = fs.batch(); b.set(ref, { ...partFields(p), qty: +initialQty || 0, reserved: 0, branchId: BR }); if (+initialQty) b.set(col('moves').doc(), { partId: p.id, qty: +initialQty, kind: 'adjust', ref: lang() === 'ar' ? 'رصيد افتتاحي' : 'Opening stock', by: me.id, at: Date.now(), branchId: BR }); await b.commit(); }
    else await ref.update(partFields(p));
    return p;
  }
  const old = DB.parts[p.id]; DB.parts[p.id] = { ...p, qty: old ? old.qty : (+initialQty || 0), reserved: old ? old.reserved : 0 };
  saveDemo(); emit(); return p;
});
export const deletePart = wrap(async id => { if (fs) await col('parts').doc(id).delete(); else { delete DB.parts[id]; saveDemo(); emit(); } });
export const adjustStock = wrap(async (id, delta, note) => {
  if (fs) { await fs.runTransaction(async tx => { const r = col('parts').doc(id), s = await tx.get(r); tx.update(r, { qty: (+s.data().qty || 0) + delta }); move(tx, id, delta, 'adjust', note); }); return; }
  DB.parts[id].qty += delta; DB.moves.unshift({ id: newId(), partId: id, qty: delta, kind: 'adjust', ref: note, by: me.id, at: Date.now() }); saveDemo(); emit();
});
export const saveSupplier = wrap(async s => {
  if (!s.id) s.id = newId();
  if (fs) await col('suppliers').doc(s.id).set(clean({ name: s.name, contact: s.contact || '', phone: s.phone || '', email: s.email || '', branchId: s.branchId || BR }));
  else { DB.suppliers[s.id] = s; saveDemo(); emit(); }
  return s;
});
export const deleteSupplier = wrap(async id => { if (fs) await col('suppliers').doc(id).delete(); else { delete DB.suppliers[id]; saveDemo(); emit(); } });
export const savePO = wrap(async po => {
  if (!po.id) po.id = newId();
  const d = clean({ ref: po.ref, supplierId: po.supplierId || null, status: po.status, lines: po.lines, createdAt: po.createdAt || Date.now(), receivedAt: po.receivedAt || null, branchId: po.branchId || BR });
  if (fs) await col('pos').doc(po.id).set(d); else { DB.pos[po.id] = { ...d, id: po.id }; saveDemo(); emit(); }
  return po;
});
export const deletePO = wrap(async id => { if (fs) await col('pos').doc(id).delete(); else { delete DB.pos[id]; saveDemo(); emit(); } });
export const receivePO = wrap(async id => {
  if (fs) {
    await fs.runTransaction(async tx => {
      const r = col('pos').doc(id), s = await tx.get(r); if (!s.exists || s.data().status === 'received') throw new Error('Already received');
      const po = s.data(), refs = po.lines.map(l => col('parts').doc(l.part_id)), snaps = [];
      for (const pr of refs) snaps.push(await tx.get(pr));
      snaps.forEach((ps, i) => { if (!ps.exists) return; const l = po.lines[i], u = { qty: (+ps.data().qty || 0) + +l.qty }; if (+l.cost) u.cost = +l.cost; tx.update(refs[i], u); move(tx, l.part_id, +l.qty, 'in', po.ref); });
      tx.update(r, { status: 'received', receivedAt: Date.now() });
    });
    return;
  }
  const po = DB.pos[id]; if (!po || po.status === 'received') return;
  po.lines.forEach(l => { const p = DB.parts[l.part_id]; if (p) { p.qty += +l.qty; if (l.cost) p.cost = +l.cost; DB.moves.unshift({ id: newId(), partId: p.id, qty: +l.qty, kind: 'in', ref: po.ref, by: me.id, at: Date.now() }); } });
  po.status = 'received'; po.receivedAt = Date.now(); saveDemo(); emit();
});

/* ---------- team & settings ---------- */
const saveDemoUsers = () => { const u = { ...DB.profiles }; delete u[me.id]; LS.set('fp_demo_users', u); };
// Change another person's role and/or status (active, pending, rejected, disabled).
export const updateUser = wrap(async (id, patch) => {
  const d = clean({ ...patch, ...(patch.status === 'active' ? { approvedBy: me.id, approvedAt: Date.now() } : {}) });
  if (fs) await col('users').doc(id).update(d);
  else { DB.profiles[id] = { ...DB.profiles[id], ...d }; saveDemoUsers(); emit(); }
});
export const setRole = (id, role) => updateUser(id, { role });
export const saveSettings = wrap(async s => {
  const d = { ...s }; if ('workshop' in d) { d.name = d.workshop; delete d.workshop; }
  if (fs) { await col('branches').doc(BR).set(clean(d), { merge: true }); if (BR === 'main' && s.workshop) await col('settings').doc('main').set({ workshop: s.workshop }, { merge: true }).catch(() => { }); }
  else { DB.branches[BR] = { ...(DB.branches[BR] || {}), ...d }; }
  DB.settings = { ...DB.settings, ...s }; applyBranchConfig(); if (!fs) saveDemo(); emit();
});

/* ---------- demo sample data ---------- */
function demoUsers() {
  const ar = lang() === 'ar', now = Date.now();
  return {
    'demo-t1': { id: 'demo-t1', name: ar ? 'عمر خان (تجريبي)' : 'Omar Khan (sample)', email: 'omar@example.com', role: 'technician', status: 'pending', phone: '0503334444', empId: 'T-014', specialty: 'Brakes & suspension', requestedAt: now - 36e5 },
    'demo-m1': { id: 'demo-m1', name: ar ? 'ليلى حسن (تجريبي)' : 'Layla Hassan (sample)', email: 'layla@example.com', role: 'manager', status: 'pending', phone: '0505556666', branch: 'Al Quoz', requestedAt: now - 72e5 },
    'demo-t2': { id: 'demo-t2', name: ar ? 'رافي كومار (تجريبي)' : 'Ravi Kumar (sample)', email: 'ravi@example.com', role: 'technician', status: 'active', phone: '0507778888', empId: 'T-009', specialty: 'Electrical & A/C', requestedAt: now - 864e6 },
  };
}
function seed() {
  const s1 = newId(), s2 = newId();
  const ar = lang() === 'ar';
  const P = (nm2, sku, category, unit, qty, min, cost, price, sup, links, defQty = 1, location = '') => ({ id: newId(), name: ar ? nm2[1] : nm2[0], sku, category, unit, qty, reserved: 0, min, cost, price, supplierId: sup, links, defQty, location });
  const parts = [
    P(['Brake pad set, front', 'طقم فحمات أمامي'], 'BP-F-221', 'part', 'set', 6, 4, 140, 320, s1, ['bpf'], 1, 'A1'),
    P(['Brake pad set, rear', 'طقم فحمات خلفي'], 'BP-R-118', 'part', 'set', 3, 4, 110, 260, s1, ['bpr'], 1, 'A1'),
    P(['Brake disc, front (pair)', 'أقراص فرامل أمامية (زوج)'], 'BD-F-280', 'part', 'pair', 2, 2, 260, 540, s1, ['bdf'], 1, 'A2'),
    P(['Brake disc, rear (pair)', 'أقراص فرامل خلفية (زوج)'], 'BD-R-260', 'part', 'pair', 1, 2, 220, 460, s1, ['bdr'], 1, 'A2'),
    P(['Tyre 205/55 R16', 'إطار 205/55 R16'], 'TY-205-55', 'tyre', 'pc', 12, 8, 210, 360, s2, ['tfl', 'tfr', 'trl', 'trr', 'tage'], 1, 'T-rack'),
    P(['Engine oil 5W-30 synthetic', 'زيت محرك 5W-30 صناعي'], 'OIL-5W30', 'fluid', 'L', 64, 40, 18, 38, s2, ['eol', 'eolv'], 4.5, 'Drum 1'),
    P(['Oil filter', 'فلتر زيت'], 'OF-115', 'consumable', 'pc', 18, 10, 14, 45, s2, ['eol', 'eolv'], 1, 'B3'),
    P(['Engine air filter', 'فلتر هواء المحرك'], 'AF-302', 'consumable', 'pc', 9, 6, 28, 85, s2, ['eaf'], 1, 'B3'),
    P(['Cabin air filter', 'فلتر هواء المقصورة'], 'CF-210', 'consumable', 'pc', 4, 6, 24, 75, s2, ['lcf'], 1, 'B3'),
    P(['Wiper blade set', 'طقم مساحات'], 'WB-24-18', 'consumable', 'set', 7, 4, 30, 90, s2, ['lwb'], 1, 'B4'),
    P(['Battery 12 V 70 Ah', 'بطارية 12 فولت 70 أمبير'], 'BAT-70', 'battery', 'pc', 3, 3, 290, 520, s1, ['bv', 'bsoh', 'bterm'], 1, 'C1'),
    P(['Coolant, ready-mix', 'سائل تبريد جاهز'], 'CL-RM', 'fluid', 'L', 40, 20, 9, 22, s2, ['ecf', 'ecl', 'icl'], 5, 'Drum 2'),
    P(['Brake fluid DOT 4', 'زيت فرامل DOT 4'], 'BF-DOT4', 'fluid', 'L', 6, 5, 22, 55, s1, ['bfl'], 1, 'B1'),
    P(['Spark plug, iridium', 'شمعة إشعال إيريديوم'], 'SP-IR', 'part', 'pc', 16, 8, 32, 70, s1, ['esp', 'isp'], 4, 'B2'),
    P(['Timing belt kit', 'طقم سير توقيت'], 'TB-KIT-1', 'part', 'kit', 1, 1, 480, 950, s1, ['itb'], 1, 'C2'),
    P(['Transmission fluid ATF', 'زيت ناقل حركة ATF'], 'ATF-WS', 'fluid', 'L', 18, 12, 28, 60, s2, ['iatf'], 6, 'Drum 3'),
    P(['Washer fluid', 'سائل غسيل الزجاج'], 'WF-1', 'fluid', 'L', 25, 10, 4, 12, s2, ['lwf'], 2, 'Shelf D'),
  ];
  return {
    insp: {}, appr: {}, moves: [], pos: {},
    parts: Object.fromEntries(parts.map(p => [p.id, p])),
    suppliers: { [s1]: { id: s1, name: ar ? 'الخليج لقطع غيار السيارات (تجريبي)' : 'Gulf Auto Parts (sample)', contact: 'Sales desk', phone: '0501111111', email: 'orders@example.com' }, [s2]: { id: s2, name: ar ? 'النور للزيوت والإطارات (تجريبي)' : 'Al Noor Lubricants & Tyres (sample)', contact: 'Rashid', phone: '0502222222', email: 'rashid@example.com' } },
    settings: { workshop: ar ? 'ورشة فحص برو' : 'Fahas Pro Workshop', phone: '', cur: 'AED' },
  };
}
