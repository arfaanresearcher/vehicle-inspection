// Fahas Pro app shell: login, navigation, inspection wizard, manager review, team. Arabic by default, English toggle.
import * as data from './data.js?v=202612081556';
import { DB, getMe, isDemo, local as LS } from './data.js?v=202612081556';
import { esc, fmt, when, ago, jobNo, isToday, SEC, BY, ST, CHK, inType, itemsFor, secsFor, spec, ev, action, reading, summarize, scoreCol, vinInfo, newId, itName, secName, stLabel, chkLabel, unitL, stockUnit, applyChecklist, TIERS, estTotals } from './checklist.js?v=202612081556';
import { buildReport, buildBlank, deliver } from './pdf.js?v=202612081556';
import { dashHTML } from './dashboard.js?v=202612081556';
import * as inv from './inventory.js?v=202612081556';
import * as su from './setup.js?v=202612081556';
import * as adm from './admin.js?v=202612081556';
import { BRAND } from './config.js?v=202612081556';
import { MAKES, YEARS, modelsFor } from './vehicles.js?v=202612081556';
import { ccOpts, joinPhone, waNum } from './phone.js?v=202612081556';
import { t, lang, setLang, locale, reload as reloadLang } from './i18n.js?v=202612081556';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const toast = m => { const el = $('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3000); };
const me = () => getMe();
const isMgr = () => ['manager', 'admin'].includes((me() || {}).role);
const isAdmin = () => (me() || {}).role === 'admin';
const nm = id => (DB.profiles[id] || {}).name || (me() && id === me().id ? me().name : t('Technician'));
const curAppr = x => { const a = DB.appr[x.id]; return a && a.rev === x.rev ? a : null; };
function statusOf(x) { if (x.status === 'draft') return 'progress'; const a = curAppr(x); if (!a) return 'pending'; return a.decision === 'approved' ? (a.completedAt ? 'completed' : 'approved') : 'returned'; }
const SL = s => t({ progress: 'In progress', pending: 'Awaiting approval', approved: 'Approved', completed: 'Completed', returned: 'Returned' }[s]);
const typeL = ty => t(ty === 'major' ? 'Major' : 'Minor');
const jobRef = ref => { const x = DB.insp[ref]; return x ? `${jobNo(x)} · ${x.vehicle.plate}` : ref || ''; };
const today = () => new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
const langBtn = cls => `<button class="${cls} langb" data-lang="${lang() === 'ar' ? 'en' : 'ar'}" aria-label="${lang() === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.8 2.5 15.2 0 18M12 3c-2.5 2.8-2.5 15.2 0 18"/></svg>${lang() === 'ar' ? 'EN' : 'ع'}</button>`;

let view = 'home', jobsTab = 'all', jobsQ = '', curId = null, D = null, stepIx = 0, saveT = null, syncT = null, pendingR = false, authMode = 'in', started = false;
// PIN sign-in link: app.html?pin=<login ID>&n=<first name>. The device remembers it for next time.
let pinUser = LS.get('fp_pin', null);
{ const q = new URLSearchParams(location.search); if (q.get('pin')) { pinUser = { id: q.get('pin'), name: q.get('n') || '' }; LS.set('fp_pin', pinUser); authMode = 'pin'; } else if (pinUser) authMode = 'pin'; }
const EST = {}, EST3 = {}, CMT = {}, PSEL = {}, VALID = {};
const ymd = d => { const z = new Date(d); return `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, '0')}-${String(z.getDate()).padStart(2, '0')}`; };
const dateL = (ms, l) => new Date(ms).toLocaleDateString(locale(l), { day: 'numeric', month: 'short', year: 'numeric' });
const tierL = k => (TIERS.find(x => x[0] === k) || [k, k])[lang() === 'ar' ? 2 : 1];
const totHTML = (xid, cur) => { const tt = estTotals({ est: EST[xid], est3: EST3[xid] }); return TIERS.map(([k]) => `<span class="tot3"><small>${tierL(k)}</small><b>${cur} ${fmt(tt[k], 2)}</b></span>`).join(''); };

const ctx = { isMgr, isAdmin, me, nm, statusOf, toast, render: () => render(), jobRef, count: ty => itemsFor(ty).length, rowHTML: x => rowHTML(x), typeL };
inv.init(ctx); adm.init(ctx); su.init(ctx);

/* ---------- sign in, registration, first-time setup, waiting for approval ---------- */
const ROLE_INFO = {
  technician: { icon: 'jobs', title: 'Technician', desc: 'Do minor and major inspections on your phone, add photos and readings, and send them for approval.' },
  manager: { icon: 'home', title: 'Manager', desc: 'Watch inspections live, approve jobs, price parts, send reports to owners and run inventory.' },
};
const SPECIALTIES = ['General mechanic', 'Brakes & suspension', 'Electrical & A/C', 'Tyres & alignment', 'Engine & transmission', 'Body & paint'];
let regRole = null, adminExists = true, unwatchMe = null;
const brandHTML = () => `<a class="brand" href="index.html"><img src="assets/logo.svg" alt="">${lang() === 'ar' ? `${BRAND.ar} <small>${BRAND.name}</small>` : `${BRAND.name} <small class="ar">${BRAND.ar}</small>`}</a>`;
function authShell(inner) {
  document.body.className = 'nowrap';
  $('#root').innerHTML = `<div class="login"><div class="art"><div class="artTop">${brandHTML()}<span class="langM">${langBtn('x')}</span></div>
   <div class="artMid"><h1>${t('Inspect. Approve. Deliver.')}</h1><p>${t('Digital vehicle inspections, approved and delivered.')}</p>${DB.settings._loaded ? `<p style="color:#fff;font-weight:600">${esc(DB.settings.workshop)}</p>` : ''}
   <ol class="steps3"><li><b>1</b><span><strong>${t('Technician inspects')}</strong>${t('60 checkpoints on the phone, with specs and wear %.')}</span></li><li><b>2</b><span><strong>${t('Manager approves')}</strong>${t('Reviews live, adds parts, approves in one tap.')}</span></li><li><b>3</b><span><strong>${t('Owner receives')}</strong>${t('A clear PDF report in English or Arabic.')}</span></li></ol></div>
   <svg class="big" viewBox="0 0 200 120" aria-hidden="true"><path d="M20 110a80 80 0 0 1 160 0" fill="none" stroke="#2a313c" stroke-width="18" stroke-linecap="round"/><path d="M20 110a80 80 0 0 1 120-69" fill="none" stroke="#0a5cff" stroke-width="18" stroke-linecap="round"/><path d="M78 104l16 16 34-38" fill="none" stroke="#00c46e" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
   <div class="authp"><div class="authTop">${langBtn('x')}</div>${inner}</div></div>`;
  $$('#root [data-lang]').forEach(b => b.addEventListener('click', () => { setLang(b.dataset.lang); renderLogin(); }));
  $$('#root [data-auth]').forEach(b => b.addEventListener('click', () => { authMode = b.dataset.auth; if (b.dataset.role) regRole = b.dataset.role; if (authMode === 'up' && !b.dataset.role) regRole = null; renderLogin(); }));
}
const PHF = (name, label, req) => `<label class="fld"><span>${t(label)}${req ? ' <i>*</i>' : ''}</span><div class="phw"><select name="${name}_cc" aria-label="${t('Country code')}" dir="ltr">${ccOpts('+971')}</select><input name="${name}" type="tel" inputmode="tel" autocomplete="tel-national" dir="ltr" placeholder="50 123 4567"></div></label>`;
const FLD = (name, label, attrs = '', req) => `<label class="fld"><span>${t(label)}${req ? ' <i>*</i>' : ''}</span><input name="${name}" ${attrs}></label>`;
function renderLogin(msg = '') {
  if (unwatchMe) { unwatchMe(); unwatchMe = null; }
  const m = authMode;
  if (m === 'up' && !regRole) return authShell(`<div class="authf"><h2>${t('Create an account')}</h2><p class="note-s" style="margin-top:0">${t('Choose your role. An admin approves new accounts before they can use the app.')}</p>
    <div class="rolecards">${Object.entries(ROLE_INFO).map(([k, r]) => `<button type="button" class="rolecard" data-auth="up" data-role="${k}">${icon(r.icon, 28)}<b>${t(r.title)}</b><span>${t(r.desc)}</span></button>`).join('')}</div>
    <p class="note-s">${t('Admins are created once, when the workshop is first set up.')}</p>
    <p style="margin:14px 0 0"><button type="button" class="linkb" data-auth="in">${t('I have an account')}</button></p></div>`);
  let body = '';
  if (m === 'pin' && pinUser) body = `<h2>${pinUser.name ? t('Hi {name}', { name: esc(pinUser.name) }) : t('Sign in with your PIN')}</h2><p class="note-s" style="margin-top:0">${t('Enter the 6-digit PIN your workshop sent you.')}</p>
    <input type="text" name="username" value="${esc(pinUser.id)}" autocomplete="username" hidden>
    <label class="fld"><span>${t('PIN')}</span><input class="pinbox" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" dir="ltr" autofocus></label>
    <p class="note-s">${t('Forgot your PIN? Ask your admin to send you a new one on WhatsApp.')}</p>`;
  else if (m === 'pinfind') body = `<h2>${t('Technician sign-in')}</h2><p class="note-s" style="margin-top:0">${t('Use the mobile number your workshop added and your 6-digit PIN.')}</p>
    ${PHF('phone', 'Mobile number')}
    <details class="note-s lidbox" style="margin:-4px 0 10px"><summary>${t('No mobile? Use a login ID')}</summary>${FLD('lid', 'Login ID', 'dir="ltr" autocapitalize="off" autocomplete="username" placeholder="trial-abc123"')}</details>
    <label class="fld"><span>${t('PIN')}</span><input class="pinbox" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" dir="ltr"></label>
    <p class="note-s">${t('Forgot your PIN? Ask your admin to send you a new one on WhatsApp.')}</p>`;
  else if (m === 'in') body = `<h2>${t('Sign in')}</h2><p class="note-s" style="margin-top:0">${isDemo() ? t('Demo mode: any email and password works, and you sign in as the admin. Connect Firebase to use real accounts.') : t('Technicians, managers and admins all sign in here. You land on the page for your role.')}</p>
    ${FLD('email', 'Email', 'type="email" autocomplete="email" inputmode="email" dir="ltr" required')}${FLD('pw', 'Password', 'type="password" autocomplete="current-password" minlength="6" dir="ltr" required')}`;
  else if (m === 'forgot') body = `<h2>${t('Reset your password')}</h2>${FLD('email', 'Email', 'type="email" autocomplete="email" inputmode="email" dir="ltr" required')}`;
  else if (m === 'up') {
    const r = ROLE_INFO[regRole];
    body = `<button type="button" class="mini" data-auth="up">${t('← Change role')}</button><h2 style="margin-top:10px">${t(regRole === 'manager' ? 'Register as a manager' : 'Register as a technician')}</h2><p class="note-s" style="margin-top:0">${t(r.desc)}</p>
    ${FLD('name', 'Full name', 'autocomplete="name" required', 1)}${FLD('email', 'Email', 'type="email" autocomplete="email" inputmode="email" dir="ltr" required', 1)}${PHF('phone', 'Mobile', 1)}
    ${regRole === 'technician' ? `<div class="g2">${FLD('empId', 'Employee ID', 'dir="ltr" placeholder="T-001"')}<label class="fld"><span>${t('Specialty')}</span><select name="specialty">${SPECIALTIES.map(s => `<option value="${s}">${t(s)}</option>`).join('')}</select></label></div>` : FLD('branch', 'Branch or department', 'placeholder="' + t('e.g. Service reception') + '"')}
    ${Object.keys(DB.branches).length > 1 ? `<label class="fld"><span>${t('Workshop')}</span><select name="branchId">${Object.values(DB.branches).map(b => `<option value="${esc(b.id)}">${esc(b.name || '')}</option>`).join('')}</select></label>` : ''}
    ${FLD('pw', 'Password', 'type="password" autocomplete="new-password" minlength="6" dir="ltr" required', 1)}`;
  } else if (m === 'setup') body = `<h2>${t('Set up your workshop')}</h2><p class="note-s" style="margin-top:0">${t('This creates the admin account. It is only done once; everyone else registers and you approve them.')}</p>
    <h3 class="sub">${t('Workshop')}</h3>${FLD('workshop', 'Workshop name', 'required', 1)}${PHF('wphone', 'Workshop phone')}${FLD('cur', 'Currency', 'value="AED" maxlength="4" dir="ltr"')}
    <h3 class="sub">${t('Admin account')}</h3>${FLD('name', 'Full name', 'autocomplete="name" required', 1)}${FLD('email', 'Email', 'type="email" autocomplete="email" inputmode="email" dir="ltr" required', 1)}${PHF('phone', 'Mobile')}${FLD('pw', 'Password', 'type="password" autocomplete="new-password" minlength="6" dir="ltr" required', 1)}`;
  const btn = { pinfind: 'Sign in', pin: 'Sign in', in: 'Sign in', forgot: 'Send reset link', up: 'Send registration', setup: 'Create workshop and admin' }[m];
  const links = m === 'pin' ? `<button type="button" class="linkb" data-auth="pinfind">${t('Not you? Sign in with another number')}</button><button type="button" class="linkb" data-auth="in">${t('Sign in with email')}</button>`
    : m === 'pinfind' ? `<button type="button" class="linkb" data-auth="in">${t('Admin or manager? Sign in with email')}</button>`
    : m === 'in' ? `<button type="button" class="linkb" data-auth="up">${t('Create an account')}</button>${!isDemo() ? `<button type="button" class="linkb" data-auth="forgot">${t('Forgot password?')}</button>` : ''}`
    : `<button type="button" class="linkb" data-auth="in">${t('I have an account')}</button>`;
  const pinCta = m === 'in' ? `<button type="button" class="btn pincta" data-auth="${pinUser ? 'pin' : 'pinfind'}">${icon('key', 20)}<span><b>${t('Technician? Sign in with PIN')}</b><small>${pinUser && pinUser.name ? t('Continue as {name}', { name: esc(pinUser.name) }) : t('Mobile number and 6-digit PIN')}</small></span></button><div class="orline"><span>${t('or with email')}</span></div>` : '';
  authShell(`<form id="auth" class="authf" novalidate>${m === 'in' ? body.replace('</p>', '</p>' + pinCta) : body}<div class="err" id="aerr">${esc(msg)}</div>
   <button class="btn pri" style="width:100%;min-height:50px" type="submit">${t(btn)}</button>
   <p style="margin:14px 0 0;display:flex;flex-wrap:wrap;gap:4px 16px">${links}</p>
   ${m === 'in' && !adminExists ? `<div class="setupcall"><b>${t('New workshop?')}</b> ${t('No admin has been set up yet.')} <button type="button" class="btn" data-auth="setup">${t('Set up your workshop')}</button></div>` : ''}</form>`);
  const pbx = $('#auth [name=pin]'); if (pbx) { if (m === 'pin') pbx.focus(); pbx.addEventListener('input', () => { pbx.value = pbx.value.replace(/\D/g, '').slice(0, 6); if (pbx.value.length === 6 && m === 'pin') $('#auth').requestSubmit(); }); }
  $('#auth').addEventListener('submit', async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); Object.keys(f).forEach(k => f[k] = String(f[k]).trim()); ['phone', 'wphone'].forEach(k => { if (k in f && m !== 'pinfind') { f[k] = joinPhone(f[k + '_cc'], f[k]); delete f[k + '_cc']; } });
    const err = x => { $('#aerr').textContent = x; };
    if (m === 'pinfind') {
      const pin = (f.pin || '').replace(/\D/g, ''), pb = e.target.querySelector('[name=pin]'), b = e.target.querySelector('[type=submit]');
      const raw = (f.phone || '').trim(), lid = ((f.lid || '').trim() || (/[a-z]/i.test(raw) ? raw : '')).toLowerCase(), ph = lid ? '' : joinPhone(f.phone_cc, raw);
      if (!lid && ph.replace(/\D/g, '').length < 8) { const dt = e.target.querySelector('details'); if (dt) dt.open = true; const pe = e.target.querySelector(raw ? '[name=phone]' : '[name=lid]') || e.target.querySelector('[name=phone]'); pe.classList.add('bad'); pe.focus(); return err(t('Enter your mobile number, or your login ID if you have no mobile (trial accounts).')); }
      if (pin.length !== 6) { pb.classList.add('bad'); pb.focus(); return err(t('Enter your 6-digit PIN')); }
      b.disabled = true;
      try {
        const L = lid ? { loginId: lid, n: '' } : await data.findLogin(ph);
        if (!L) { b.disabled = false; return err(t('This number is not set up for PIN sign-in. Ask your admin to add you.')); }
        const u = await data.signInPin(L.loginId, pin);
        pinUser = { id: L.loginId, name: L.n || (u && u.name || '').split(' ')[0] }; LS.set('fp_pin', pinUser); afterAuth(u);
      } catch (x) { b.disabled = false; pb.value = ''; pb.focus(); err(/password|credential|user-not-found|invalid/i.test(x && (x.code || x.message) || '') ? t('Wrong PIN. Try again, or ask your admin for a new one.') : (x.message || t('Could not sign in'))); }
      return;
    }
    if (m === 'pin') {
      const pin = (f.pin || '').replace(/\D/g, ''), pb = e.target.querySelector('[name=pin]');
      if (pin.length !== 6) { pb.classList.add('bad'); pb.focus(); return err(t('Enter your 6-digit PIN')); }
      const b = e.target.querySelector('[type=submit]'); b.disabled = true;
      try { afterAuth(await data.signInPin(pinUser.id, pin)); } catch (x) { b.disabled = false; pb.value = ''; pb.focus(); err(/password|credential|user-not-found|invalid/i.test(x && (x.code || x.message) || '') ? t('Wrong PIN. Try again, or ask your admin for a new one.') : (x.message || t('Could not sign in'))); }
      return;
    }
    const need = m === 'setup' ? ['workshop', 'name', 'email', 'pw'] : m === 'up' ? ['name', 'email', 'phone', 'pw'] : ['email'];
    e.target.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));
    const miss = need.filter(k => !f[k]);
    if (miss.length) { miss.forEach(k => { const el = e.target.querySelector(`[name="${k}"]`); if (el) el.classList.add('bad'); }); const first = e.target.querySelector(`[name="${miss[0]}"]`); if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); first.focus({ preventScroll: true }); } const lbl = first && first.closest('label') && first.closest('label').querySelector('span'); return err(t('Fill in the fields marked *') + (lbl ? ' — ' + lbl.textContent.replace('*', '').trim() : '')); }
    if (!f.email) return err(t('Enter your email'));
    const b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try {
      if (m === 'forgot') { await data.resetPw(f.email); authMode = 'in'; return renderLogin(t('Check your email for a reset link.')); }
      if ((f.pw || '').length < 6) { b.disabled = false; return err(t('Password needs at least 6 characters')); }
      if ((m === 'up' || m === 'setup') && !f.name) { b.disabled = false; return err(t('Fill in the fields marked *')); }
      if (m === 'up' && !f.phone) { b.disabled = false; return err(t('Fill in the fields marked *')); }
      if (m === 'setup' && !f.workshop) { b.disabled = false; return err(t('Fill in the fields marked *')); }
      const u = m === 'up' ? await data.signUp(f.email, f.pw, { ...f, role: regRole }) : m === 'setup' ? await data.setupWorkshop(f.email, f.pw, f) : await data.signIn(f.email, f.pw);
      afterAuth(u);
    } catch (x) { b.disabled = false; err(x && x.message ? x.message : t('Could not sign in')); }
  });
}
function afterAuth(u) {
  if (!u) return renderLogin();
  if (u.status === 'active') return enter();
  renderPending(u);
}
function renderPending(u) {
  const st = u.status;
  const head = st === 'pending' ? 'Waiting for approval' : st === 'rejected' ? 'Registration not approved' : st === 'disabled' ? 'Account disabled' : 'Account not set up';
  const txt = st === 'pending' ? t('Your {role} registration was sent. {who} will approve it; this page opens the app by itself as soon as they do.', { role: t(u.role === 'manager' ? 'manager' : 'technician'), who: t(u.role === 'manager' ? 'The admin' : 'A manager or the admin') })
    : st === 'none' ? t('This sign-in has no workshop profile. Ask the admin to check your account.') : t('Contact your workshop admin if you think this is a mistake.');
  authShell(`<div class="authf pend"><div class="pendicon ${st}">${st === 'pending' ? '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/><path d="M24 13v12l8 5"/></svg>' : '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/><path d="M16 16l16 16M32 16L16 32"/></svg>'}</div>
   <h2>${t(head)}</h2><p>${txt}</p>
   <div class="kv" style="margin:14px 0"><span>${t('Name')}</span><b>${esc(u.name)}</b><span>${t('Email')}</span><b dir="ltr" style="text-align:start">${esc(u.email)}</b><span>${t('Role')}</span><b>${t(u.role === 'manager' ? 'Manager' : u.role === 'admin' ? 'Admin' : 'Technician')}</b></div>
   <button class="btn" type="button" id="pout">${t('Sign out')}</button></div>`);
  $('#pout').addEventListener('click', async () => { await data.signOut(); authMode = 'in'; renderLogin(); });
  if (st === 'pending') unwatchMe = data.watchMe(x => { if (x.status === 'active') { unwatchMe && unwatchMe(); unwatchMe = null; toast(t('Your account was approved')); enter(); } else if (x.status !== 'pending') renderPending(x); });
}
async function enter() {
  if (!started) { data.onChange(soft); started = true; }
  $('#root').innerHTML = `<div class="top"><div class="wrap"><h1>${lang() === 'ar' ? BRAND.ar : BRAND.name}</h1><p>${t('Loading your workshop…')}</p></div></div>`;
  try { await data.start(); } catch (e) { toast(t('Could not load data. Check your connection.')); }
  view = isAdmin() ? 'admin' : 'home'; render();
  if (unwatchMe) unwatchMe();
  unwatchMe = data.watchMe(x => { if (x.status !== 'active') { data.signOut(); renderPending(x); } else soft(); });
}
function soft() {
  if (!me() || view === 'wiz') return;
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#root').contains(a)) { pendingR = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (pendingR) { pendingR = false; setTimeout(soft, 60); } });

/* ---------- shell ---------- */
const ICON = { key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', jobs: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  inv: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', admin: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>', team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.6c2.6.2 4.6 1.9 5.3 5.4"/>',
};
const icon = (k, sz = 24) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;
function shell(body) {
  const pend = isMgr() ? adm.pendingFor().length : 0;
  const tabs = isAdmin() ? [['admin', 'Admin'], ['home', 'Dashboard'], ['jobs', 'Jobs'], ['inv', 'Inventory'], ['team', 'Account']]
    : isMgr() ? [['home', 'Home'], ['jobs', 'Jobs'], ['inv', 'Inventory'], ['team', 'Team']]
    : [['home', 'Home'], ['jobs', 'Jobs'], ['inv', 'Inventory'], ['team', 'Account']];
  const u = me();
  return `<header class="appbar"><div class="wrap"><a class="brand" href="index.html"><img src="assets/logo.svg" alt="">${lang() === 'ar' ? `${BRAND.ar} <small>${BRAND.name}</small>` : `${BRAND.name} <small class="ar">${BRAND.ar}</small>`}</a>${langBtn('x')}<span class="sp"></span><button class="x ico" data-go="inv" aria-label="${t('Inventory')}" title="${t('Inventory')}">${icon('inv', 20)}</button><div class="who"><b>${esc(u.name)}</b>${t(isAdmin() ? 'Admin' : isMgr() ? 'Manager' : 'Technician')}</div><button class="x" data-a="signout">${t('Sign out')}</button></div></header>
  ${isDemo() ? `<div class="demo"><div class="wrap"><b>${t('Demo mode')}</b> ${t('data stays in this browser. View as')} <span class="seg">${['technician', 'manager', 'admin'].map(r => `<button data-role="${r}" class="${me().role === r ? 'on' : ''}">${t(r === 'admin' ? 'Admin' : r === 'manager' ? 'Manager' : 'Technician')}</button>`).join('')}</span></div></div>` : ''}
  <main>${body}</main>
  <nav class="tabbar" aria-label="${t('Main')}"><div class="wrap" style="--n:${tabs.length}">${tabs.map(([k, l]) => `<button data-go="${k}" class="${view === k || (k === 'jobs' && ['detail', 'done'].includes(view)) ? 'on' : ''}">${icon(k)}${t(l)}${(k === 'admin' || (k === 'team' && !isAdmin())) && pend ? `<em class="badge">${pend}</em>` : ''}</button>`).join('')}</div></nav>`;
}
function render() {
  if (!me()) return renderLogin();
  document.body.className = view === 'wiz' ? 'wizmode' : '';
  const root = $('#root');
  if (view === 'wiz') { root.innerHTML = wizHTML(); afterWiz(); return; }
  let body = '';
  if (view === 'home') body = isMgr() ? dashHTML(ctx) : techHome();
  else if (view === 'jobs') body = jobsHTML();
  else if (view === 'detail') body = detailHTML();
  else if (view === 'done') body = doneHTML();
  else if (view === 'inv') body = inv.html();
  else if (view === 'team') body = teamHTML();
  else if (view === 'admin') body = isAdmin() ? adm.adminHTML() : dashHTML(ctx);
  if (isAdmin() && view !== 'admin' && Object.keys(DB.branches).length > 1) body = body.replace('<div class="top"><div class="wrap">', `<div class="top"><div class="wrap"><div class="brbar">${su.switcher()}</div>`);
  root.innerHTML = shell(body);
  animate();
  if (view === 'detail') afterDetail();
  if (view === 'inv') inv.after();
}
function go(v) { view = v; render(); window.scrollTo(0, 0); }

function rowHTML(x, i = 0) {
  const s = summarize(x), st = statusOf(x), pr = st === 'progress';
  const ring = pr ? `<span class="sc" style="border-color:#5b6bff;color:#5b6bff;font-size:13px">${x.progress || 0}%</span>` : `<span class="sc" style="border-color:${scoreCol(s.score)};color:${scoreCol(s.score)}">${s.score}</span>`;
  return `<button class="row" data-open="${esc(x.id)}" style="animation-delay:${Math.min(i, 8) * 40}ms">${ring}<span class="m"><span class="pl" dir="ltr">${esc(x.vehicle.plate || t('New vehicle'))}</span><small><bdi>${esc([x.vehicle.make, x.vehicle.model].filter(Boolean).join(' '))}</bdi>${x.vehicle.make ? ' · ' : ''}${typeL(x.type)}${pr ? ` · ${esc(x.step || '')}` : ` · ${t('{n} replace', { n: s.rep.length })}`} · ${esc(nm(x.techId))} · ${pr ? ago(x.updatedAt) : when(x.submittedAt)}</small></span><span class="pill p-${st}">${SL(st)}</span></button>`;
}
const startBtns = () => `<div class="start"><button class="big" data-new="minor"><b>${t('Minor check')}</b><small>${t('{n} points · about 30 min', { n: itemsFor('minor').length })}</small></button><button class="big maj" data-new="major"><b>${t('Major check')}</b><small>${t('{n} points · about 90 min', { n: itemsFor('major').length })}</small></button></div>`;
ctx.startBtns = startBtns; ctx.today = today; ctx.icon = icon;
function techHome() {
  const mine = Object.values(DB.insp).filter(x => x.techId === me().id).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const dr = LS.get('fp_draft', null), ret = mine.filter(x => statusOf(x) === 'returned'), prog = mine.filter(x => statusOf(x) === 'progress' && (!dr || dr.id !== x.id));
  const td = mine.filter(x => isToday(x.submittedAt));
  return `<div class="top"><div class="wrap"><p>${today()}</p><h1>${t('Hello, {name}', { name: esc(me().name.split(' ')[0]) })}</h1><p>${t('{n} inspections submitted today.', { n: td.length })}</p>${startBtns()}</div></div>
  <div class="wrap">
  ${dr ? `<h2 class="sec">${t('Continue')}</h2><button class="row" data-resume><span class="sc" style="border-color:var(--acc);color:var(--acc);font-size:13px">${pctOf(dr)}%</span><span class="m"><span class="pl" dir="ltr">${esc(dr.vehicle.plate || t('Unsaved draft'))}</span><small>${t('{type} check · tap to continue', { type: typeL(dr.type) })}</small></span><span class="pill p-draft">${t('Draft')}</span></button>` : ''}
  ${ret.length ? `<h2 class="sec">${t('Returned to you')}</h2>${ret.map(rowHTML).join('')}` : ''}
  ${prog.length ? `<h2 class="sec">${t('In progress on another device')}</h2>${prog.map(rowHTML).join('')}` : ''}
  <h2 class="sec">${t('My recent inspections')}</h2>
  ${mine.filter(x => x.status === 'submitted').slice(0, 10).map(rowHTML).join('') || `<div class="empty">${t('Nothing yet. Start a minor or major check above.')}</div>`}
  <button class="btn" data-go="inv" style="margin-top:14px">${icon('inv', 20)} ${t('Check parts in stock')}</button>
  <div style="height:30px"></div></div>`;
}
function jobsHTML() {
  const term = jobsQ.trim().toLowerCase();
  const all = Object.values(DB.insp).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cnt = s => all.filter(x => statusOf(x) === s).length;
  const list = all.filter(x => (jobsTab === 'all' || statusOf(x) === jobsTab) && (!term || [x.vehicle.plate, x.vehicle.make, x.vehicle.model, x.owner.name, x.owner.phone, jobNo(x)].join(' ').toLowerCase().includes(term)));
  const tabs = [['all', 'All'], ['progress', 'In progress'], ['pending', 'Awaiting'], ['approved', 'Approved'], ['returned', 'Returned'], ['completed', 'Completed']];
  return `<div class="top"><div class="wrap"><h1>${t('Jobs')}</h1><p>${t(isMgr() ? 'Every inspection in the workshop.' : 'Your inspections.')} ${t('{n} in total.', { n: all.length })}</p></div></div>
  <div class="wrap"><div class="srch"><input type="search" id="jq" placeholder="${t('Search plate, owner, phone or job no.')}" value="${esc(jobsQ)}" aria-label="${t('Search jobs')}"></div>
  <div class="tabs">${tabs.map(([k, l]) => `<button data-jt="${k}" class="${jobsTab === k ? 'on' : ''}">${t(l)}${k !== 'all' ? ` (${cnt(k)})` : ''}</button>`).join('')}</div>
  ${list.length ? list.slice(0, 200).map(rowHTML).join('') : `<div class="empty">${t('No jobs match.')}</div>`}
  <div class="acts" style="margin:18px 0 30px"><button class="btn" data-blank="minor">${t('Blank minor checklist (PDF)')}</button><button class="btn" data-blank="major">${t('Blank major checklist (PDF)')}</button></div></div>`;
}

/* ---------- wizard ---------- */
const wizSteps = () => ['veh', ...secsFor(D.type).map(s => s.id), 'sum'];
const stepName = (k, l) => k === 'veh' ? t('Vehicle & owner', null, l) : k === 'sum' ? t('Summary & submit', null, l) : secName(SEC[k], l);
const g = p => p.split('.').reduce((o, k) => o == null ? o : o[k], D) ?? '';
const pctOf = x => { const s = summarize(x); return Math.round(s.done / s.total * 100); };
function newDraft(type) {
  D = { id: newId().replace(/-/g, '').slice(0, 16), rev: 0, branchId: data.branch(), type, createdAt: Date.now(), techId: me().id, vehicle: { plate: '', make: '', model: '', year: '', vin: '', odo: '', fuel: 'Petrol' }, owner: { name: '', cc: '+971', phone: '', email: '', lang: lang() }, items: {}, photos: {}, notes: '', confirm: false };
  stepIx = 0; saveDraft(); go('wiz');
}
function saveDraft() {
  clearTimeout(saveT); saveT = setTimeout(() => { if (!D) return; D.step = stepIx; LS.set('fp_draft', D); }, 300);
  clearTimeout(syncT); syncT = setTimeout(syncNow, 2500);
}
function syncNow() {
  if (!D || !D.vehicle.plate) return;
  const steps = wizSteps();
  data.syncDraft({ id: D.id, rev: D.rev || 0, type: D.type, status: 'draft', progress: pctOf(D), step: stepName(steps[stepIx] || 'veh'), vehicle: D.vehicle, owner: D.owner, items: D.items, notes: D.notes, photoIds: [], techId: D.techId || me().id, createdAt: D.createdAt, submittedAt: null }).catch(() => { });
}
function secCount(k) { const its = SEC[k].items.filter(i => inType(i, D.type)), odo = +D.vehicle.odo; let d = 0, r = 0; its.forEach(i => { const e = ev(i, D.items[i.id], odo); if (e) { d++; if (e.st === 'rep') r++; } }); return { d, t: its.length, r }; }
function chipsHTML() { return wizSteps().map((k, i) => { let ex = ''; if (k !== 'veh' && k !== 'sum') { const c = secCount(k); ex = `<em>${c.d}/${c.t}</em>${c.r ? '<i style="background:var(--rep)"></i>' : c.d === c.t ? '<i style="background:var(--ok)"></i>' : ''}`; } return `<button data-step="${i}" class="${i === stepIx ? 'on' : ''}">${stepName(k)}${ex}</button>`; }).join(''); }
function wizHTML() {
  const steps = wizSteps(), k = steps[stepIx], p = pctOf(D);
  let body = '';
  if (k === 'veh') body = vehHTML(); else if (k === 'sum') body = sumHTML(); else body = `<h2>${secName(SEC[k])}</h2><p class="note-s">${t('Enter the reading. Wear % and the action are worked out for you.')}</p>` + SEC[k].items.filter(i => inType(i, D.type)).map(cardHTML).join('');
  const next = stepIx < steps.length - 1 ? t('Next: {step}', { step: stepName(steps[stepIx + 1]) }) : t('Submit for approval');
  return `<div class="wh"><div class="wrap narrow"><div class="whi"><button class="x" data-a="exit">${t('Close')}</button><div class="wt"><small>${t('{type} check · step {i} of {n}', { type: typeL(D.type), i: stepIx + 1, n: steps.length })}</small><b dir="auto">${esc(D.vehicle.plate || t('New inspection'))}</b></div><div class="ring"><svg viewBox="0 0 46 46"><circle class="bgc" cx="23" cy="23" r="19" pathLength="100"/><circle class="fg" cx="23" cy="23" r="19" pathLength="100" style="stroke-dashoffset:${100 - p}"/></svg><span>${p}%</span></div></div><nav class="chips">${chipsHTML()}</nav></div></div>
  <div class="wrap narrow"><section class="step">${body}</section></div>
  <div class="wf"><div class="wrap narrow wfi">${stepIx > 0 ? `<button data-a="prev">${t('Back')}</button>` : ''}<button class="pri" data-a="${k === 'sum' ? 'submit' : 'next'}">${next}</button></div></div>`;
}
const F = (p, l, a = '', req) => `<label class="fld"><span>${t(l)}${req ? ' <i>*</i>' : ''}</span><input data-f="${p}" value="${esc(g(p))}" ${a}></label>`;
const usedCars = () => { const mk = new Set(), md = {}; Object.values(DB.insp).forEach(x => { const a = (x.vehicle.make || '').trim(), b = (x.vehicle.model || '').trim(); if (a) { mk.add(a); if (b) (md[a.toLowerCase()] = md[a.toLowerCase()] || new Set()).add(b); } }); return { mk, md }; };
const makeOpts = () => [...new Set([...MAKES, ...usedCars().mk])].sort((a, b) => a.localeCompare(b)).map(m => `<option value="${esc(m)}">`).join('');
const modelOpts = mk => modelsFor(mk, [...(usedCars().md[String(mk || '').trim().toLowerCase()] || [])]).map(m => `<option value="${esc(m)}">`).join('');
function vehHTML() {
  const FUEL = ['Petrol', 'Diesel', 'Hybrid', 'Electric'];
  return `<h2>${t('Vehicle & owner')}</h2><p class="note-s">${t("Type the chassis number and the year and make fill in by themselves. The owner's mobile is where the approved report goes.")}</p>
  <div class="box"><h3>${t('Inspection type')}</h3><div class="types"><button data-type="minor" class="${D.type === 'minor' ? 'on' : ''}"><b>${t('Minor')}</b><small>${t('{n} points · tyres, brakes, fluids, battery, lights', { n: itemsFor('minor').length })}</small></button><button data-type="major" class="${D.type === 'major' ? 'on' : ''}"><b>${t('Major')}</b><small>${t('{n} points · adds underbody, suspension, intervals, road test', { n: itemsFor('major').length })}</small></button></div></div>
  <div class="box"><h3>${t('Vehicle')}</h3><div class="g2">${F('vehicle.plate', 'Plate number', 'autocapitalize="characters" dir="ltr"', 1)}${F('vehicle.odo', 'Odometer (km)', 'inputmode="numeric" dir="ltr"', 1)}</div>
  ${F('vehicle.vin', 'Chassis number (17 characters)', 'maxlength="17" autocapitalize="characters" dir="ltr"')}
  <div class="g2">${F('vehicle.make', 'Make', 'list="dl-make" autocomplete="off" placeholder="' + t('Type or pick, e.g. Toyota') + '"')}${F('vehicle.model', 'Model', 'list="dl-model" autocomplete="off" placeholder="' + t('Type or pick') + '"')}${F('vehicle.year', 'Model year', 'list="dl-year" inputmode="numeric" maxlength="4" autocomplete="off" dir="ltr"')}<label class="fld"><span>${t('Fuel')}</span><select data-f="vehicle.fuel">${FUEL.map(f => `<option value="${f}" ${D.vehicle.fuel === f ? 'selected' : ''}>${t(f)}</option>`).join('')}</select></label></div>
  <p class="note-s" style="margin:-4px 0 0">${t('Not in the list? Just type it.')}</p>
  <datalist id="dl-make">${makeOpts()}</datalist><datalist id="dl-model">${modelOpts(D.vehicle.make)}</datalist><datalist id="dl-year">${YEARS.map(y => `<option value="${y}">`).join('')}</datalist></div>
  <div class="box"><h3>${t('Owner')}</h3>${F('owner.name', 'Owner name', 'autocomplete="off"', 1)}<div class="g2"><label class="fld"><span>${t('Mobile (WhatsApp)')} <i>*</i></span><div class="phw"><select data-f="owner.cc" aria-label="${t('Country code')}" dir="ltr">${ccOpts(D.owner.cc || '+971')}</select><input data-f="owner.phone" value="${esc(g('owner.phone'))}" type="tel" inputmode="tel" placeholder="50 123 4567" dir="ltr"></div></label>${F('owner.email', 'Email', 'inputmode="email" dir="ltr"')}</div>
  <label class="fld"><span>${t('Report language for the owner')}</span><select data-f="owner.lang"><option value="ar" ${D.owner.lang !== 'en' ? 'selected' : ''}>العربية</option><option value="en" ${D.owner.lang === 'en' ? 'selected' : ''}>English</option></select></label></div>`;
}
function ctlHTML(it, val) {
  const v = val.v ?? '';
  if (it.k === 'c') return `<div class="chk">${Object.keys(CHK).map(c => `<button data-v="${c}" class="${v === c ? 'on' : ''}">${chkLabel(c)}</button>`).join('')}</div>`;
  if (it.k === 's') return `<input type="range" min="0" max="100" step="5" value="${v === '' ? 0 : esc(v)}" aria-label="${t('Wear percent')}"><div class="q" dir="ltr">${[0, 25, 50, 75, 100].map(q => `<button data-q="${q}">${q} %</button>`).join('')}</div>`;
  const u = unitL(it.k === 'i' ? 'km' : it.u), st = it.k === 'i' ? 1000 : it.st;
  return `<div class="num" dir="ltr"><button data-s="-1" aria-label="${t('Decrease')}">−</button><input type="number" inputmode="decimal" step="${st}" value="${esc(v)}" placeholder="${t(it.k === 'i' ? 'km at last change' : 'reading')}" aria-label="${esc(itName(it))}"><span class="u">${u}</span><button data-s="1" aria-label="${t('Increase')}">+</button></div>${it.k === 'i' ? `<div class="hint">${t('Odometer when last replaced.')} <button class="mini" data-a="orig">${t('Never replaced')}</button> <span class="due"></span></div>` : ''}`;
}
function cardHTML(it, i) {
  const val = D.items[it.id] || {}, e = ev(it, val, +D.vehicle.odo);
  return `<div class="it ${e ? 'st-' + e.st : ''}" data-id="${it.id}" style="animation-delay:${i * 35}ms"><div class="ith"><div class="nm"><b>${esc(itName(it))}</b><small>${esc(spec(it))}</small></div><div class="gauge"><svg viewBox="0 0 64 36"><path class="gt" d="M6 32 A26 26 0 0 1 58 32" pathLength="100"/><path class="gv" d="M6 32 A26 26 0 0 1 58 32" pathLength="100"/></svg><span>–</span></div></div>
  <div class="ctl">${ctlHTML(it, val)}</div>
  <div class="itf"><span class="chip"></span><span class="act"></span><button class="mini ${val.na ? 'on' : ''}" data-a="na">${t('N/A')}</button><button class="mini" data-a="note">${t('Note')}</button><label class="mini">${t('Photo')}<input type="file" accept="image/*" capture="environment" hidden></label></div>
  <textarea class="note" placeholder="${t('Note for manager and owner')}" ${val.note ? '' : 'hidden'}>${esc(val.note || '')}</textarea>
  <img class="ph" alt="${esc(itName(it))}" ${D.photos[it.id] ? `src="${D.photos[it.id]}"` : 'hidden'}></div>`;
}
function updateCard(id, anim) {
  const it = BY[id], c = $(`.it[data-id="${id}"]`); if (!c) return;
  const val = D.items[id] || {}, e = ev(it, val, +D.vehicle.odo);
  c.className = 'it' + (e ? ' st-' + e.st : '');
  const gv = c.querySelector('.gv'), gs = c.querySelector('.gauge span'), ch = c.querySelector('.chip');
  const w = e && e.w != null ? e.w : 0;
  const apply = () => { gv.style.strokeDashoffset = 100 - w; gv.style.stroke = e ? ST[e.st].c : 'var(--line)'; };
  anim ? requestAnimationFrame(() => requestAnimationFrame(apply)) : apply();
  gs.textContent = !e ? '–' : e.st === 'na' ? t('N/A') : it.k === 'r' ? t(e.w === 0 ? 'In spec' : 'Out') : Math.round(e.w) + '%';
  gs.style.color = e ? ST[e.st].c : '';
  ch.textContent = e ? stLabel(e.st) : t('Not set'); ch.className = 'chip' + (e && e.st !== 'na' ? ' c-' + e.st : '');
  c.querySelector('.act').textContent = action(it, e);
  c.querySelector('[data-a=na]').classList.toggle('on', !!val.na);
  const due = c.querySelector('.due'); if (due) due.textContent = val.v !== '' && val.v != null && !val.na ? t('Due at {km} km', { km: fmt(+val.v + it.iv) }) : '';
}
function updateHead() { const p = pctOf(D), r = $('.ring .fg'); if (r) { r.style.strokeDashoffset = 100 - p; $('.ring span').textContent = p + '%'; } const n = $('.chips'); if (n) n.innerHTML = chipsHTML(); }
function afterWiz() { animate(); $$('.it').forEach(c => updateCard(c.dataset.id, true)); const on = $('.chips .on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }
function setVal(id, patch) { D.items[id] = { ...(D.items[id] || {}), ...patch }; updateCard(id); updateHead(); saveDraft(); }
const flagRow = (r, odo, extra = '') => `<div class="fi"><div class="m"><b>${esc(itName(r.it))}</b><small>${esc(reading(r.it, r.val, odo))} · ${esc(spec(r.it))}</small>${extra}</div><span class="chip c-${r.e.st}">${stLabel(r.e.st)}</span></div>`;
function sumHTML() {
  const s = summarize(D), miss = s.rows.filter(r => !r.e);
  return `<h2>${t('Summary & submit')}</h2><div class="box"><div class="hero2">${dialHTML(s.score)}<div>${tallyHTML(s)}<p class="note-s">${t('{d} of {n} checks done', { d: s.done, n: s.total })}${s.na ? ` · ${t('{n} not applicable', { n: s.na })}` : ''}.</p></div></div></div>
  ${miss.length ? `<div class="box"><h3>${t('{n} checks still open', { n: miss.length })}</h3>${miss.slice(0, 14).map(r => `<button class="mini" data-jump="${r.it.sec}" style="margin:0 0 6px 6px">${esc(itName(r.it))}</button>`).join('')}</div>` : ''}
  ${s.rep.length + s.mon.length ? `<div class="box"><h3>${t('Needs attention')}</h3>${[...s.rep, ...s.mon].map(r => flagRow(r, +D.vehicle.odo, `<div class="bar"><i data-w="${Math.round(r.e.w)}" style="background:${ST[r.e.st].c}"></i></div>`)).join('')}</div>` : ''}
  <label class="fld"><span>${t('General notes for the manager')}</span><textarea id="gnotes" placeholder="${t('Customer concerns, extra findings…')}">${esc(D.notes)}</textarea></label>
  <label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="conf" ${D.confirm ? 'checked' : ''} style="width:24px;height:24px;flex:none"> <span>${t('I confirm these readings were taken on this vehicle today.')}</span></label>`;
}
const tallyHTML = s => `<div class="tally"><div style="background:var(--rep)"><b>${s.rep.length}</b><span>${stLabel('rep')}</span></div><div style="background:var(--mon)"><b>${s.mon.length}</b><span>${stLabel('mon')}</span></div><div style="background:var(--ok)"><b>${s.ok}</b><span>${stLabel('ok')}</span></div></div>`;
const dialHTML = sc => `<div class="dial"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="var(--line)" pathLength="100"/><circle class="fg" cx="60" cy="60" r="50" stroke="${scoreCol(sc)}" pathLength="100" data-v="${sc}"/></svg><div><b data-count="${sc}">0</b><small>${t('health score')}</small></div></div>`;
function labelStacks() { $$('table.stack').forEach(tb => { const hs = [...tb.querySelectorAll('thead th')].map(th => th.textContent); tb.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => td.dataset.l = hs[i] || '')); }); }
function animate() {
  labelStacks();
  requestAnimationFrame(() => requestAnimationFrame(() => { $$('.dial .fg').forEach(c => c.style.strokeDashoffset = 100 - c.dataset.v); $$('.bar i[data-w]').forEach(b => b.style.width = b.dataset.w + '%'); }));
  const rm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  $$('[data-count]').forEach(b => { const to = +b.dataset.count, t0 = performance.now(); const f = tm => { const k = rm ? 1 : Math.min(1, (tm - t0) / 1100); b.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); });
}
function validVeh() { let ok = true; ['vehicle.plate', 'vehicle.odo', 'owner.name', 'owner.phone'].forEach(p => { const bad = !String(g(p)).trim(); const el = $(`[data-f="${p}"]`); if (el) el.classList.toggle('bad', bad); if (bad) ok = false; }); if (!ok) toast(t('Fill in the fields marked *')); return ok; }
async function submit() {
  const s = summarize(D);
  if (s.done < s.total) return toast(t('{n} checks still open', { n: s.total - s.done }));
  if (!D.confirm) return toast(t('Tick the confirmation first'));
  const btn = $('[data-a=submit]'); btn.disabled = true; btn.textContent = t('Sending…');
  clearTimeout(syncT); clearTimeout(saveT);
  const doc = { id: D.id, rev: (D.rev || 0) + 1, type: D.type, status: 'submitted', progress: 100, step: t('Submitted'), createdAt: D.createdAt, submittedAt: Date.now(), vehicle: D.vehicle, owner: D.owner, items: D.items, notes: D.notes, photoIds: Object.keys(D.photos), techId: D.techId || me().id, branchId: D.branchId || data.branch(), ck: itemsFor(D.type).map(i => i.id) };
  try { await data.saveInspection(doc, D.photos); LS.del('fp_draft'); curId = doc.id; D = null; go('done'); }
  catch (e) { btn.disabled = false; btn.textContent = t('Submit for approval'); toast(t('Could not send. Check your connection and try again.')); }
}
function doneHTML() { const x = DB.insp[curId]; return `<div class="wrap done"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="48"/><path d="M38 62 L54 77 L84 45"/></svg><h2 style="font-size:28px;margin:10px 0 4px">${t('Sent for approval')}</h2><p class="note-s">${x ? `${t('Job')} <bdi>${jobNo(x)}</bdi> · <span dir="ltr">${esc(x.vehicle.plate)}</span>` : ''}<br>${t('The manager sees it on their dashboard now.')}</p><div class="acts" style="justify-content:center;margin-top:20px"><button class="btn pri" data-new="minor">${t('New minor check')}</button><button class="btn" data-new="major">${t('New major check')}</button><button class="btn" data-go="home">${t('Home')}</button></div></div>`; }

/* ---------- review, approval, report ---------- */
function partsFor(itemId) { const all = Object.values(DB.parts); return { match: all.filter(p => p.links.includes(itemId)), other: all.filter(p => !p.links.includes(itemId)) }; }
function initSel(x, flags) {
  if (PSEL[x.id]) return;
  const a = curAppr(x), sel = PSEL[x.id] = {}, est = EST[x.id];
  if (a && a.parts) a.parts.forEach(l => sel[l.item_id] = { partId: l.part_id, qty: l.qty });
  else flags.forEach(r => { if (r.e.st !== 'rep') return; const { match } = partsFor(r.it.id); const p = match.sort((a1, b1) => (b1.qty - b1.reserved) - (a1.qty - a1.reserved))[0]; if (p) { sel[r.it.id] = { partId: p.id, qty: p.defQty }; if (est[r.it.id] == null) est[r.it.id] = +(p.price * p.defQty).toFixed(2); const o = EST3[x.id] && EST3[x.id][r.it.id]; if (o && !+o.oem) o.oem = +(p.price * p.defQty).toFixed(2); } });
}
function tierInputs(xid, iid, cur) {
  const v = (EST3[xid][iid] = EST3[xid][iid] || { oem: '', aft: '', used: '', lab: '' });
  return `<div class="tiers"><div class="tl">${t('Replacement price ({c})', { c: cur })}</div>${[...TIERS.map(([k]) => [k, tierL(k)]), ['lab', t('Labour')]].map(([k, l]) => `<label><span>${l}</span><input data-e3="${iid}" data-k="${k}" inputmode="decimal" dir="ltr" value="${esc(v[k] ?? '')}" placeholder="–"></label>`).join('')}</div>`;
}
function detailHTML() {
  const x = DB.insp[curId]; if (!x) return `<div class="wrap" style="padding:40px 16px"><p>${t("This inspection isn't available.")}</p><button class="btn" data-go="jobs">${t('Back to jobs')}</button></div>`;
  const s = summarize(x), st = statusOf(x), a = curAppr(x), odo = +x.vehicle.odo, edit = isMgr() && st === 'pending', cur = esc(DB.settings.cur);
  EST[x.id] = EST[x.id] || { ...((a && a.est) || {}) }; CMT[x.id] = CMT[x.id] ?? ((a && a.comment) || '');
  if (!VALID[x.id]) VALID[x.id] = ymd((a && a.validUntil) || Date.now() + (+DB.settings.validDays || 14) * 864e5);
  if (!EST3[x.id]) { EST3[x.id] = JSON.parse(JSON.stringify((a && a.est3) || {})); if (!a) s.rep.forEach(r => { if (EST3[x.id][r.it.id]) return; const pr = r.it.pr || {}; EST3[x.id][r.it.id] = { oem: pr.oem ?? '', aft: pr.aft ?? '', used: pr.used ?? '', lab: pr.lab ?? '' }; }); }
  const flags = [...s.rep, ...s.mon];
  const prog = st === 'progress';
  if (!prog) initSel(x, flags); const sel = PSEL[x.id] || {};

  const partLine = r => {
    const ps = sel[r.it.id] || {}, p = DB.parts[ps.partId];
    if (edit) {
      const { match, other } = partsFor(r.it.id); const free = p ? p.qty - p.reserved : 0;
      const opt = q => `<option value="${esc(q.id)}" ${ps.partId === q.id ? 'selected' : ''}>${esc(q.name)} · ${cur} ${fmt(q.price, 2)} · ${t('{n} {u} free', { n: +(q.qty - q.reserved).toFixed(2), u: esc(stockUnit(q.unit)) })}</option>`;
      return `<div class="link"><div><label>${t('Part from stock')}</label><select data-part="${r.it.id}"><option value="">${t('No part')}</option>${match.length ? `<optgroup label="${t('Suggested')}">${match.map(opt).join('')}</optgroup>` : ''}${other.length ? `<optgroup label="${t('All stock')}">${other.map(opt).join('')}</optgroup>` : ''}</select></div><div><label>${t('Qty')}${p ? ` (${esc(stockUnit(p.unit))})` : ''}</label><input data-pq="${r.it.id}" inputmode="decimal" dir="ltr" value="${esc(ps.qty ?? '')}" ${p ? '' : 'disabled'}></div>${r.e.st === 'rep' ? '' : `<div class="e"><label>${t('Estimate')} ${cur}</label><input data-est="${r.it.id}" inputmode="decimal" dir="ltr" value="${esc(EST[x.id][r.it.id] ?? '')}"></div>`}</div>${r.e.st === 'rep' ? tierInputs(x.id, r.it.id, cur) : ''}${p && +ps.qty > free ? `<div class="warn">${t('Only {n} {u} free: order more from Inventory.', { n: +free.toFixed(2), u: esc(stockUnit(p.unit)) })}</div>` : ''}`;
    }
    const e3 = (EST3[x.id] || {})[r.it.id], pv = e3 ? TIERS.filter(([k2]) => +e3[k2]).map(([k2]) => `${tierL(k2)} ${cur} ${fmt(+e3[k2] + (+e3.lab || 0), 2)}`) : [];
    return `${p ? `<small>${t('Part')}: ${esc(p.name)} × ${ps.qty}</small>` : ''}${pv.length ? `<small>${pv.join(' · ')}${+e3.lab ? ` (${t('incl. labour {c} {v}', { c: cur, v: fmt(+e3.lab, 2) })})` : ''}</small>` : EST[x.id][r.it.id] ? `<small>${t('Estimate')} ${cur} ${fmt(EST[x.id][r.it.id], 2)}</small>` : ''}`;
  };
  return `<div class="top"><div class="wrap narrow"><button class="x" data-go="jobs">${t('Back')}</button><h1 style="margin-top:12px" dir="auto">${esc(x.vehicle.plate || t('New vehicle'))}</h1><p><bdi>${esc([x.vehicle.year, x.vehicle.make, x.vehicle.model].filter(Boolean).join(' '))}</bdi> · ${t('{type} check', { type: typeL(x.type) })} · ${t('Job')} <bdi>${jobNo(x)}</bdi></p><p style="margin-top:8px"><span class="pill p-${st}">${SL(st)}</span></p></div></div>
  <div class="wrap narrow">
  ${prog ? `<div class="box"><h3><span class="dot"></span> ${t('{name} is on “{step}”', { name: esc(nm(x.techId)), step: esc(x.step || t('Vehicle & owner')) })}</h3><div class="bar" style="height:12px"><i data-w="${x.progress || 0}" style="background:var(--acc)"></i></div><p class="note-s">${t('{p}% done · updated {ago}. Readings so far are below; this page updates live.', { p: x.progress || 0, ago: ago(x.updatedAt) })}</p>${x.techId === me().id ? `<button class="btn pri" data-a="resume-server">${t('Continue this inspection')}</button>` : ''}</div>` : ''}
  <div class="box"><div class="hero2">${dialHTML(s.score)}<div>${tallyHTML(s)}
  <div class="kv" style="margin-top:12px"><span>${t('Owner')}</span><b>${esc(x.owner.name)}</b><span>${t('Mobile')}</span><b dir="ltr" style="text-align:start">${esc((x.owner.cc && !/^\+/.test(x.owner.phone) ? x.owner.cc + ' ' : '') + x.owner.phone)}</b><span>${t('Odometer')}</span><b>${fmt(odo)} ${unitL('km')}</b><span>${t('Technician')}</span><b>${esc(nm(x.techId))}${x.submittedAt ? ' · ' + when(x.submittedAt) : ''}</b>${a ? `<span>${t(a.decision === 'approved' ? 'Approved' : 'Returned')}</span><b>${esc(nm(a.by))} · ${when(a.at)}</b>` : ''}${a && a.completedAt ? `<span>${t('Completed')}</span><b>${when(a.completedAt)}</b>` : ''}</div></div></div></div>
  ${a && a.decision === 'returned' ? `<div class="box" style="border-color:var(--rep)"><h3>${t("Manager's note")}</h3><p style="margin:0">${esc(a.comment)}</p></div>` : ''}
  ${x.notes ? `<div class="box"><h3>${t('Technician notes')}</h3><p style="margin:0;white-space:pre-wrap">${esc(x.notes)}</p></div>` : ''}
  <div class="box"><h3>${flags.length ? t('{n} items need attention', { n: flags.length }) : t(prog ? 'Nothing flagged yet' : 'Nothing needs attention')}</h3>${flags.map(r => flagRow(r, odo, `<small>${esc(action(r.it, r.e))}${r.val.note ? ` · “${esc(r.val.note)}”` : ''}</small><div class="bar"><i data-w="${Math.round(r.e.w)}" style="background:${ST[r.e.st].c}"></i></div>${(x.photoIds || []).includes(r.it.id) ? `<img data-ph="${esc(x.id + '__' + r.it.id)}" alt="${esc(itName(r.it))}" hidden>` : ''}${prog ? '' : partLine(r)}`)).join('')}
  ${flags.length && !prog ? `<div class="totrow"><span>${t('Total estimate')}</span><div id="tot">${totHTML(x.id, cur)}</div></div><p class="note-s" style="text-align:end;margin:4px 0 0">${t('Each total includes labour. A blank option uses the original price.')}</p>${edit ? `<label class="fld validf"><span>${t('Prices valid until')}</span><input type="date" data-valid="1" value="${esc(VALID[x.id])}" min="${ymd(Date.now())}"></label>` : a && a.validUntil ? `<p class="note-s" style="text-align:end;margin:4px 0 0">${t('Prices valid until {d}', { d: dateL(a.validUntil) })}${a.validUntil < Date.now() ? ` · <b style="color:var(--rep)">${t('expired')}</b>` : ''}</p>` : ''}` : ''}</div>
  <details class="box"><summary style="cursor:pointer;font-weight:600">${t('All {n} checks', { n: s.total })}</summary><table class="t stack" style="margin-top:10px"><thead><tr><th>${t('Check')}</th><th>${t('Reading')}</th><th class="r">${t('Wear')}</th><th>${t('Status')}</th></tr></thead><tbody>${s.rows.map(r => `<tr><td>${esc(itName(r.it))}</td><td>${esc(reading(r.it, r.val, odo))}</td><td class="r">${r.e && r.e.w != null ? Math.round(r.e.w) + ' %' : '–'}</td><td>${r.e ? `<span class="chip ${r.e.st !== 'na' ? 'c-' + r.e.st : ''}">${stLabel(r.e.st)}</span>` : ''}</td></tr>`).join('')}</tbody></table></details>
  ${edit ? `<div class="box"><h3>${t('Decision')}</h3><label class="fld"><span>${t('Note to owner (printed on the report), or the reason for returning')}</span><textarea id="cmt">${esc(CMT[x.id])}</textarea></label><div class="acts"><button class="btn okb" data-a="approve">${t('Approve & send to owner')}</button><button class="btn danger" data-a="return">${t('Return to technician')}</button></div><p class="note-s">${t('Approving reserves the selected parts in stock and builds the PDF report.')}</p></div>` : ''}
  ${x.submittedAt ? `<div class="box"><h3>${t('Inspection report')}</h3><p class="note-s" style="margin-top:0">${t(st === 'approved' || st === 'completed' ? 'Approved report, ready for the owner.' : 'Preview of the report. It is marked "Awaiting approval" until a manager approves it.')}</p><div class="acts"><button class="btn pri" data-a="viewpdf" data-l="en">${t('View PDF (English)')}</button><button class="btn" data-a="viewpdf" data-l="ar">${t('View PDF (Arabic)')}</button></div></div>` : ''}
  ${st === 'approved' || st === 'completed' ? reportActs(x, s) : ''}
  ${st === 'returned' && x.techId === me().id ? `<div class="box"><button class="btn pri" data-a="fix">${t('Fix & resubmit')}</button></div>` : ''}
  <div style="height:40px"></div></div>`;
}
function ownerMsg(x, s) {
  const l = x.owner.lang === 'en' ? 'en' : 'ar', a = curAppr(x) || {}, total = Object.values(a.est || {}).reduce((tt, v) => tt + (+v || 0), 0), tt = estTotals(a);
  const car = [x.vehicle.make, x.vehicle.model].filter(Boolean).join(' ') || t('vehicle', null, l);
  const list = rs => rs.length ? rs.map(r => itName(r.it, l)).join(l === 'ar' ? '، ' : ', ') : t('none', null, l);
  return t('Dear {name}, the {type} inspection of your {car} ({plate}) is complete.', { name: x.owner.name, type: t(x.type === 'major' ? 'major' : 'minor', null, l), car, plate: x.vehicle.plate }, l)
    + `\n${t('Health score', null, l)}: ${s.score}/100\n${t('Replace now', null, l)}: ${list(s.rep)}\n${t('Monitor', null, l)}: ${list(s.mon)}`
    + (tt.has && a.est3 && Object.keys(a.est3).length ? `\n${t('Estimated total', null, l)}:\n` + TIERS.map(([k, en, ar]) => `• ${l === 'ar' ? ar : en}: ${DB.settings.cur} ${fmt(tt[k], 2)}`).join('\n') : total ? `\n${t('Estimated total', null, l)}: ${DB.settings.cur} ${fmt(total, 2)}` : '') + (a.validUntil && (tt.has || total) ? `\n${t('Prices valid until {d}', { d: dateL(a.validUntil, l) }, l)}` : '') + (a.comment ? `\n\n${a.comment}` : '')
    + `\n\n${t('Full report attached (PDF). Job {job}.', { job: jobNo(x) }, l)}\n${DB.settings.workshop}${DB.settings.phone ? ' · ' + DB.settings.phone : ''}`;
}
function reportActs(x, s) {
  const n = waNum(x.owner.phone, x.owner.cc), msg = ownerMsg(x, s), a = curAppr(x);
  const parts = (a.parts || []).map(l => { const p = DB.parts[l.part_id]; return p ? `${esc(p.name)} × ${l.qty} ${esc(stockUnit(p.unit))}` : ''; }).filter(Boolean);
  return `<div class="box"><h3>${t('Send to owner')}</h3><div class="acts"><button class="btn pri" data-a="pdf">${t('Send PDF report')}</button>${n ? `<a class="btn okb" href="https://wa.me/${n}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${t('WhatsApp message')}</a>` : ''}<button class="btn" data-a="copymsg">${t('Copy message')}</button></div><p class="note-s">${t('On a phone, Send PDF report opens the share sheet with the PDF attached: choose WhatsApp and the owner. On a computer it downloads the PDF.')} ${t('Report language: {l}.', { l: x.owner.lang === 'en' ? 'English' : 'العربية' })}${x.owner.email ? ` ${t('Email')}: <span dir="ltr">${esc(x.owner.email)}</span>` : ''}</p></div>
  ${parts.length || isMgr() ? `<div class="box"><h3>${t('Parts for this job')}</h3>${parts.length ? `<p style="margin:0 0 10px">${parts.join('<br>')}</p>` : `<p class="note-s" style="margin-top:0">${t('No parts were reserved.')}</p>`}${isMgr() && !a.completedAt ? `<button class="btn" data-a="complete">${t(parts.length ? 'Mark job completed (takes parts out of stock)' : 'Mark job completed')}</button>` : a.completedAt ? `<p class="note-s">${t('Completed')} ${when(a.completedAt)}.</p>` : ''}</div>` : ''}`;
}
function afterDetail() { $$('img[data-ph]').forEach(async im => { const d = await data.getPhoto(im.dataset.ph); if (d) { im.src = d; im.hidden = false; } }); }
async function decide(dec, btn) {
  const x = DB.insp[curId], c = (CMT[x.id] || '').trim();
  if (dec === 'returned' && !c) { toast(t('Add a reason so the technician knows what to fix')); $('#cmt').focus(); return; }
  const est = {}; Object.entries(EST[x.id]).forEach(([k, v]) => { if (v !== '' && v != null && isFinite(+v)) est[k] = +v; });
  const repIds = new Set(summarize(x).rep.map(r => r.it.id)), est3 = {};
  Object.entries(EST3[x.id] || {}).forEach(([k, v]) => { if (!repIds.has(k) || !v) return; const o = {}; ['oem', 'aft', 'used', 'lab'].forEach(f => { if (v[f] !== '' && v[f] != null && isFinite(+v[f])) o[f] = +v[f]; }); if (Object.keys(o).length) { est3[k] = o; est[k] = (o.oem || o.aft || o.used || 0) + (o.lab || 0); } });
  const parts = Object.entries(PSEL[x.id] || {}).filter(([, v]) => v.partId && +v.qty > 0).map(([item_id, v]) => ({ item_id, part_id: v.partId, qty: +v.qty }));
  if (btn) btn.disabled = true;
  const vu = VALID[x.id] ? new Date(VALID[x.id] + 'T23:59:59').getTime() : null;
  try { await data.decide(x.id, x.rev, dec, c, est, dec === 'approved' ? parts : [], est3, vu); }
  catch (e) { if (btn) btn.disabled = false; return toast(e && e.message ? e.message : t('Could not save the decision')); }
  delete PSEL[x.id]; render(); window.scrollTo(0, 0);
  toast(t(dec === 'approved' ? 'Approved. Tap “Send PDF report” to send it to the owner.' : 'Returned to the technician'));
}
// Open the report PDF in a new tab (the tab is opened first so phones don't block it).
async function viewPDF(x, l) {
  if (!window.jspdf) return toast(t('PDF tools are still loading, try again in a moment'));
  const w = window.open('', '_blank'); if (w) w.document.write(`<p style="font:16px system-ui;padding:24px">${t('Building the PDF…')}</p>`);
  try {
    const blob = await buildReport(x, nm, l === 'ar' ? 'ar' : 'en'), url = URL.createObjectURL(blob);
    if (w) w.location.href = url; else { const a = document.createElement('a'); a.href = url; a.download = `Inspection ${x.vehicle.plate} ${jobNo(x)}.pdf`; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) { console.error(e); if (w) w.close(); toast(t('Could not build the PDF')); }
}
async function sendPDF(x) {
  if (!window.jspdf) return toast(t('PDF tools are still loading, try again in a moment'));
  toast(t('Building the PDF…'));
  try {
    const l = x.owner.lang === 'en' ? 'en' : 'ar';
    const blob = await buildReport(x, nm, l), s = summarize(x);
    const r = await deliver(blob, `${l === 'ar' ? 'تقرير فحص' : 'Inspection'} ${x.vehicle.plate} ${jobNo(x)}.pdf`.replace(/[^\p{L}\p{N} ._-]/gu, ''), ownerMsg(x, s));
    toast(t(r === 'shared' ? 'Shared' : r === 'cancelled' ? 'Cancelled' : 'PDF downloaded'));
  } catch (e) { console.error(e); toast(t('Could not build the PDF')); }
}

/* ---------- team & account ---------- */
const SPEC = ['General mechanic', 'Brakes & suspension', 'Electrical & A/C', 'Tyres & alignment', 'Engine & transmission', 'Body & paint'];
function teamHTML() {
  const u = me(), techs = Object.values(DB.profiles).filter(p => p.role === 'technician' && p.status !== 'pending').sort((a, b) => a.name.localeCompare(b.name));
  const pend = isMgr() && !isAdmin() ? adm.pendingFor() : [];
  const link = location.href.split('#')[0].replace(/[^/]*$/, '') + 'app.html';
  const mgrPart = isMgr() && !isAdmin() ? `<h2 class="sec">${t('Technicians waiting for approval')}</h2>${pend.length ? pend.map(p => adm.pendingCard(p, false)).join('') : `<div class="empty">${t('Nobody is waiting. New technicians appear here after they register.')}</div>`}
   <h2 class="sec">${t('Technicians')}</h2><div class="box">${techs.length ? techs.map(p => `<div class="fi"><div class="m"><b>${esc(p.name)}</b><small>${[p.empId, p.specialty && t(p.specialty), p.phone].filter(Boolean).map(esc).join(' · ')}</small></div><select data-astatus="${esc(p.id)}" aria-label="${t('Status')}"><option value="active" ${p.status === 'active' ? 'selected' : ''}>${t('Active')}</option><option value="disabled" ${p.status === 'disabled' ? 'selected' : ''}>${t('Disabled')}</option></select></div>`).join('') : `<p class="note-s" style="margin:0">${t('No technicians yet.')}</p>`}
   <p class="note-s">${t('Send this link to new technicians:')} <b dir="ltr" style="word-break:break-all">${esc(link)}</b></p><button class="btn" data-a="copylink">${t('Copy link')}</button></div>` : '';
  return `<div class="top"><div class="wrap narrow"><h1>${t(isMgr() && !isAdmin() ? 'Team' : 'Account')}</h1><p>${esc(u.name)} · ${t(isAdmin() ? 'Admin' : isMgr() ? 'Manager' : 'Technician')}</p></div></div><div class="wrap narrow">
  ${mgrPart}
  <h2 class="sec">${t('My profile')}</h2><div class="box"><div class="g2"><label class="fld"><span>${t('Full name')}</span><input data-pf2="name" value="${esc(u.name)}"></label><label class="fld"><span>${t('Mobile')}</span><input data-pf2="phone" value="${esc(u.phone || '')}" inputmode="tel" dir="ltr"></label>
  ${u.role === 'technician' ? `<label class="fld"><span>${t('Employee ID')}</span><input data-pf2="empId" value="${esc(u.empId || '')}" dir="ltr"></label><label class="fld"><span>${t('Specialty')}</span><select data-pf2="specialty">${SPEC.map(s => `<option value="${s}" ${u.specialty === s ? 'selected' : ''}>${t(s)}</option>`).join('')}</select></label>` : `<label class="fld"><span>${t('Branch or department')}</span><input data-pf2="branch" value="${esc(u.branch || '')}"></label>`}</div>
  <p class="note-s" dir="ltr" style="text-align:start;margin-top:0">${esc(u.email || '')}</p><button class="btn pri" data-a="saveprof">${t('Save')}</button></div>
  <div class="box"><h3>${t('Language')}</h3><div class="seg"><button data-lang="en" class="${lang() === 'en' ? 'on' : ''}">English</button><button data-lang="ar" class="${lang() === 'ar' ? 'on' : ''}">العربية</button></div></div>
  ${!isDemo() ? `<div class="box"><h3>${t('Change password')}</h3><label class="fld"><span>${t('New password')}</span><input type="password" id="npw" autocomplete="new-password" minlength="6" dir="ltr"></label><button class="btn" data-a="pw">${t('Update password')}</button></div>` : ''}
  <div class="box"><button class="btn danger" data-a="signout">${t('Sign out')}</button></div><div style="height:30px"></div></div>`;
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('button,[data-open]'); if (!el || !me()) return;
  const d = el.dataset, card = el.closest('.it'), id = card && card.dataset.id;
  if (d.lang) { setLang(d.lang); if (D) saveDraft(); return render(); }
  if (view === 'inv' && d.iv) { await inv.click(el, d); return; }
  if (d.ad) { await adm.click(el, d); return; }
  if (d.su) { await su.click(el, d); return; }
  if (d.go) { const [v, f] = d.go.split(':'); if (v === 'jobs' && f) jobsTab = f; if (v === 'inv') inv.reset(); return go(v); }
  if (d.new) return newDraft(d.new);
  if ('resume' in d) { D = LS.get('fp_draft', null); if (!D) return; stepIx = D.step || 0; return go('wiz'); }
  if (d.open) { const x = DB.insp[d.open]; if (x && statusOf(x) === 'progress' && x.techId === me().id) { const dr = LS.get('fp_draft', null); if (dr && dr.id === x.id) { D = dr; stepIx = D.step || 0; return go('wiz'); } } curId = d.open; return go('detail'); }
  if (d.jt) { jobsTab = d.jt; return render(); }
  if (d.role) { data.setDemoRole(d.role); return go(d.role === 'admin' ? 'admin' : 'home'); }
  if (d.blank) { if (!window.jspdf) return toast(t('PDF tools are still loading')); const l = lang(); try { const r = await deliver(await buildBlank(d.blank, l), `${t(d.blank === 'major' ? 'Major inspection checklist' : 'Minor inspection checklist')}.pdf`, t('Inspection checklist')); toast(t(r === 'cancelled' ? 'Cancelled' : 'Checklist ready')); } catch (er) { console.error(er); toast(t('Could not build the PDF')); } return; }
  if (d.step !== undefined) { if (stepIx === 0 && +d.step > 0 && !validVeh()) return; stepIx = +d.step; saveDraft(); render(); return window.scrollTo(0, 0); }
  if (d.jump) { stepIx = wizSteps().indexOf(d.jump); render(); return window.scrollTo(0, 0); }
  if (d.type && view === 'wiz') { D.type = d.type; saveDraft(); return render(); }
  if (card && d.v) { setVal(id, { v: d.v, na: false }); card.querySelectorAll('.chk button').forEach(b => b.classList.toggle('on', b === el)); return; }
  if (card && d.q) { card.querySelector('input[type=range]').value = d.q; return setVal(id, { v: +d.q, na: false }); }
  if (card && d.s) { const it = BY[id], inp = card.querySelector('input[type=number]'), st = it.k === 'i' ? 1000 : it.st; const base = inp.value === '' ? (it.k === 'm' ? it.nw : it.k === 'r' ? it.min : +D.vehicle.odo || 0) : +inp.value; const v = Math.round((base + (inp.value === '' ? 0 : +d.s * st)) * 1000) / 1000; inp.value = v; return setVal(id, { v: String(v), na: false }); }
  switch (d.a) {
    case 'na': return setVal(id, { na: !(D.items[id] || {}).na });
    case 'orig': { card.querySelector('input[type=number]').value = 0; return setVal(id, { v: '0', na: false }); }
    case 'note': { const ta = card.querySelector('textarea'); ta.hidden = !ta.hidden; if (!ta.hidden) ta.focus(); return; }
    case 'exit': D.step = stepIx; LS.set('fp_draft', D); syncNow(); return go('home');
    case 'prev': stepIx--; saveDraft(); render(); return window.scrollTo(0, 0);
    case 'next': if (stepIx === 0 && !validVeh()) return; stepIx++; saveDraft(); render(); return window.scrollTo(0, 0);
    case 'submit': return submit();
    case 'approve': return decide('approved', el);
    case 'return': return decide('returned', el);
    case 'pdf': return sendPDF(DB.insp[curId]);
    case 'viewpdf': return viewPDF(DB.insp[curId], el.dataset.l);
    case 'copymsg': { const x = DB.insp[curId]; try { await navigator.clipboard.writeText(ownerMsg(x, summarize(x))); toast(t('Message copied')); } catch (er) { toast(t('Copy is not allowed here')); } return; }
    case 'complete': try { el.disabled = true; await data.completeJob(curId); toast(t('Job completed')); } catch (er) { el.disabled = false; toast(er.message || t('Could not complete')); } return;
    case 'fix': case 'resume-server': { const x = DB.insp[curId]; D = { ...structuredClone(x), photos: {}, confirm: false, techId: x.techId }; delete D.status; stepIx = 0; for (const pid of x.photoIds || []) { const p = await data.getPhoto(x.id + '__' + pid); if (p) D.photos[pid] = p; } saveDraft(); return go('wiz'); }
    case 'saveprof': { const n = {}; $$('[data-pf2]').forEach(i => n[i.dataset.pf2] = i.value.trim()); if (!n.name) return toast(t('Fill in the fields marked *')); try { await data.updateProfile({ ...me(), ...n }); toast(t('Saved')); render(); } catch (er) { toast(er.message || t('Could not save')); } return; }
    case 'saveset': { const n = {}; $$('[data-set]').forEach(i => n[i.dataset.set] = i.value.trim()); try { await data.saveSettings(n); toast(t('Saved')); } catch (er) { toast(er.message || t('Could not save')); } return; }
    case 'copylink': try { await navigator.clipboard.writeText(location.href.split('#')[0]); toast(t('Link copied')); } catch (er) { toast(t('Copy is not allowed here')); } return;
    case 'pw': { const v = $('#npw').value; if (v.length < 6) return toast(t('At least 6 characters')); try { await data.updatePw(v); toast(t('Password updated')); $('#npw').value = ''; } catch (er) { toast(er.message); } return; }
    case 'signout': await data.signOut(); authMode = 'in'; view = 'home'; return renderLogin();
  }
});
document.addEventListener('input', e => {
  const el = e.target; if (!me()) return;
  if (view === 'inv' && inv.input(el)) return;
  if (su.input(el)) return;
  if (el.id === 'jq') { jobsQ = el.value; const pos = el.selectionStart; render(); const n = $('#jq'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { } return; }
  const card = el.closest('.it');
  if (el.dataset.f) {
    const [o, k] = el.dataset.f.split('.'); D[o][k] = el.value; el.classList.remove('bad');
    if (k === 'make') { const dl = $('#dl-model'); if (dl) dl.innerHTML = modelOpts(el.value); }
    if (k === 'vin') { el.value = el.value.toUpperCase(); D.vehicle.vin = el.value; const vi = vinInfo(el.value); ['year', 'make'].forEach(f => { if (vi[f] && !D.vehicle[f]) { D.vehicle[f] = String(vi[f]); const fe = $(`[data-f="vehicle.${f}"]`); if (fe) fe.value = vi[f]; } }); }
    if (k === 'plate') { const b = $('.wt b'); if (b) b.textContent = el.value || t('New inspection'); }
    if (k === 'odo') updateHead();
    return saveDraft();
  }
  if (card) { const id = card.dataset.id; if (el.matches('textarea')) { D.items[id] = { ...(D.items[id] || {}), note: el.value }; return saveDraft(); } if (el.matches('input[type=number],input[type=range]')) return setVal(id, { v: el.value, na: false }); }
  if (el.id === 'gnotes') { D.notes = el.value; return saveDraft(); }
  if (el.id === 'conf') { D.confirm = el.checked; return saveDraft(); }
  if (el.id === 'cmt') { CMT[curId] = el.value; return; }
  const totUpd = () => { const te = $('#tot'); if (te) te.innerHTML = totHTML(curId, esc(DB.settings.cur)); };
  if (el.dataset.valid) { VALID[curId] = el.value; return; }
  if (el.dataset.e3) { const o = (EST3[curId][el.dataset.e3] = EST3[curId][el.dataset.e3] || {}); o[el.dataset.k] = el.value; return totUpd(); }
  if (el.dataset.est) { EST[curId][el.dataset.est] = el.value; return totUpd(); }
  if (el.dataset.pq) { const sel = PSEL[curId][el.dataset.pq]; sel.qty = el.value; const p = DB.parts[sel.partId]; if (p) { EST[curId][el.dataset.pq] = +(p.price * (+el.value || 0)).toFixed(2); const ei = $(`[data-est="${el.dataset.pq}"]`); if (ei) ei.value = EST[curId][el.dataset.pq]; totUpd(); } return; }
  if (el.dataset.part != null) { const iid = el.dataset.part, p = DB.parts[el.value]; PSEL[curId][iid] = p ? { partId: p.id, qty: p.defQty } : {}; if (p) { EST[curId][iid] = +(p.price * p.defQty).toFixed(2); const o = EST3[curId] && EST3[curId][iid]; if (o && !+o.oem) o.oem = EST[curId][iid]; } render(); return; }
});
document.addEventListener('change', async e => {
  const el = e.target; if (!me()) return;
  if (el.id === 'conf') { D.confirm = el.checked; return saveDraft(); }
  if (await adm.change(el)) return;
  if (await su.change(el)) return;
  if (el.dataset.roleOf) { try { await data.setRole(el.dataset.roleOf, el.value); toast(t('Role updated')); } catch (er) { toast(er.message || t('Could not change role')); } return; }
  if (el.type !== 'file' || !el.files[0]) return;
  const card = el.closest('.it'), id = card.dataset.id;
  try { const d = await compress(el.files[0]); D.photos[id] = d; const im = card.querySelector('img.ph'); im.src = d; im.hidden = false; saveDraft(); toast(t('Photo added')); } catch (er) { toast(t('Could not read that photo')); }
});
function compress(f) { return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(f); img.onload = () => { const k = Math.min(1, 720 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); let q = .7, d = c.toDataURL('image/jpeg', q); while (d.length > 110000 && q > .3) { q -= .1; d = c.toDataURL('image/jpeg', q); } res(d); }; img.onerror = rej; img.src = u; }); }

addEventListener('pageshow', () => { if (reloadLang()) me() ? render() : renderLogin(); });
addEventListener('storage', e => { if (e.key === 'fp_lang2' && reloadLang()) me() ? (view === 'wiz' ? null : render()) : renderLogin(); });

/* ---------- boot ---------- */
(async () => {
  await data.init();
  data.onConfig(s => applyChecklist(s.ck));
  let u = null; try { u = await data.session(); } catch (e) { }
  adminExists = await data.hasAdmin();
  if (!adminExists && !u) authMode = 'setup';
  if (u) afterAuth(u); else renderLogin();
})();
