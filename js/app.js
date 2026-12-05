// Fahas Pro app shell: login, navigation, inspection wizard, manager review, team.
import * as data from './data.js';
import { DB, getMe, isDemo, local as LS } from './data.js';
import { esc, fmt, when, ago, jobNo, isToday, SEC, BY, ST, CHK, inType, itemsFor, secsFor, spec, ev, action, reading, summarize, scoreCol, vinInfo, newId } from './checklist.js';
import { buildReport, buildBlank, deliver } from './pdf.js';
import { dashHTML } from './dashboard.js';
import * as inv from './inventory.js';
import { BRAND } from './config.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3000); };
const me = () => getMe();
const isMgr = () => (me() || {}).role === 'manager';
const nm = id => (DB.profiles[id] || {}).name || (me() && id === me().id ? me().name : 'Technician');
const curAppr = x => { const a = DB.appr[x.id]; return a && a.rev === x.rev ? a : null; };
function statusOf(x) { if (x.status === 'draft') return 'progress'; const a = curAppr(x); if (!a) return 'pending'; return a.decision === 'approved' ? (a.completedAt ? 'completed' : 'approved') : 'returned'; }
const SL = { progress: 'In progress', pending: 'Awaiting approval', approved: 'Approved', completed: 'Completed', returned: 'Returned' };
const jobRef = ref => { const x = DB.insp[ref]; return x ? `${jobNo(x)} · ${x.vehicle.plate}` : ref || ''; };

let view = 'home', jobsTab = 'all', jobsQ = '', curId = null, D = null, stepIx = 0, saveT = null, syncT = null, pendingR = false, authMode = 'in', started = false;
const EST = {}, CMT = {}, PSEL = {};

const ctx = { isMgr, me, nm, statusOf, toast, render: () => render(), jobRef, count: t => itemsFor(t).length, rowHTML: x => rowHTML(x) };
inv.init(ctx);

/* ---------- login ---------- */
function renderLogin(msg = '') {
  document.body.className = 'nowrap';
  const up = authMode === 'up', fg = authMode === 'forgot';
  $('#root').innerHTML = `<div class="login"><div class="art"><a class="brand" href="index.html"><img src="assets/logo.svg" alt="">${BRAND.name} <small class="ar">${BRAND.ar}</small></a>
   <div style="position:relative;z-index:1"><h1>Measure it. Approve it. Send it.</h1><p>${BRAND.tagline}</p><p class="ar" lang="ar" dir="rtl" style="text-align:left;color:#8fb3ff">فحص دقيق، اعتماد سريع، تقرير فوري</p></div>
   <svg class="big" viewBox="0 0 200 120" aria-hidden="true"><path d="M20 110a80 80 0 0 1 160 0" fill="none" stroke="#2a313c" stroke-width="18" stroke-linecap="round"/><path d="M20 110a80 80 0 0 1 120-69" fill="none" stroke="#0a5cff" stroke-width="18" stroke-linecap="round"/><path d="M78 104l16 16 34-38" fill="none" stroke="#00c46e" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
   <form id="auth" novalidate><h2>${up ? 'Create your account' : fg ? 'Reset your password' : 'Sign in'}</h2><p class="note-s" style="margin-top:0">${isDemo() ? 'Demo mode: any email and password works, and you sign in as the manager. Connect Supabase to use real accounts.' : up ? 'New accounts join as technicians. Your manager can change your role.' : 'Use your workshop account.'}</p>
   ${up ? '<label class="fld"><span>Full name</span><input name="name" autocomplete="name" required></label>' : ''}
   <label class="fld"><span>Email</span><input name="email" type="email" autocomplete="email" inputmode="email" required></label>
   ${fg ? '' : `<label class="fld"><span>Password</span><input name="pw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" required></label>`}
   <div class="err" id="aerr">${esc(msg)}</div>
   <button class="btn pri" style="width:100%;min-height:50px" type="submit">${up ? 'Create account' : fg ? 'Send reset link' : 'Sign in'}</button>
   <p style="margin:14px 0 0;display:flex;flex-wrap:wrap;gap:4px 16px">${up || fg ? '<button type="button" class="linkb" data-auth="in">I have an account</button>' : '<button type="button" class="linkb" data-auth="up">Create an account</button>'}${!fg && !isDemo() ? '<button type="button" class="linkb" data-auth="forgot">Forgot password?</button>' : ''}</p></form></div>`;
  $('#auth').addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.target), email = String(f.get('email') || '').trim(), pw = String(f.get('pw') || ''), name = String(f.get('name') || '').trim();
    const err = m => { $('#aerr').textContent = m; };
    if (!email) return err('Enter your email');
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try {
      if (fg) { await data.resetPw(email); authMode = 'in'; return renderLogin('Check your email for a reset link.'); }
      if (pw.length < 6) { btn.disabled = false; return err('Password needs at least 6 characters'); }
      const u = up ? await data.signUp(email, pw, name) : await data.signIn(email, pw);
      if (!u) { authMode = 'in'; return renderLogin('Account created. Confirm it from the email we sent, then sign in.'); }
      enter();
    } catch (x) { btn.disabled = false; err(x && x.message ? x.message : 'Could not sign in'); }
  });
  $$('[data-auth]').forEach(b => b.addEventListener('click', () => { authMode = b.dataset.auth; renderLogin(); }));
}
async function enter() {
  if (!started) { data.onChange(soft); started = true; }
  $('#root').innerHTML = '<div class="top"><div class="wrap"><h1>Fahas Pro</h1><p>Loading your workshop…</p></div></div>';
  try { await data.start(); } catch (e) { toast('Could not load data. Check your connection.'); }
  view = 'home'; render();
}
function soft() {
  if (!me() || view === 'wiz') return;
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#root').contains(a)) { pendingR = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (pendingR) { pendingR = false; setTimeout(soft, 60); } });

/* ---------- shell ---------- */
const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', jobs: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  inv: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.6c2.6.2 4.6 1.9 5.3 5.4"/>',
};
function shell(body) {
  const tabs = [['home', 'Home'], ['jobs', 'Jobs'], ['inv', 'Inventory'], ['team', isMgr() ? 'Team' : 'Account']];
  const u = me();
  return `<header class="appbar"><div class="wrap"><a class="brand" href="index.html"><img src="assets/logo.svg" alt="">${BRAND.name} <small class="ar">${BRAND.ar}</small></a><span class="sp"></span><div class="who"><b>${esc(u.name)}</b>${isMgr() ? 'Manager' : 'Technician'}</div><button class="x" data-a="signout">Sign out</button></div></header>
  ${isDemo() ? `<div class="demo"><div class="wrap"><b>Demo mode</b> data stays in this browser. View as <span class="seg"><button data-role="technician" class="${!isMgr() ? 'on' : ''}">Technician</button><button data-role="manager" class="${isMgr() ? 'on' : ''}">Manager</button></span></div></div>` : ''}
  <main>${body}</main>
  <nav class="tabbar" aria-label="Main"><div class="wrap" style="--n:${tabs.length}">${tabs.map(([k, l]) => `<button data-go="${k}" class="${view === k || (k === 'jobs' && ['detail', 'done'].includes(view)) ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${ICON[k]}</svg>${l}</button>`).join('')}</div></nav>`;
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
  root.innerHTML = shell(body);
  animate();
  if (view === 'detail') afterDetail();
  if (view === 'inv') inv.after();
}
function go(v) { view = v; render(); window.scrollTo(0, 0); }

function rowHTML(x, i = 0) {
  const s = summarize(x), st = statusOf(x), pr = st === 'progress';
  const ring = pr ? `<span class="sc" style="border-color:#5b6bff;color:#5b6bff;font-size:13px">${x.progress || 0}%</span>` : `<span class="sc" style="border-color:${scoreCol(s.score)};color:${scoreCol(s.score)}">${s.score}</span>`;
  return `<button class="row" data-open="${esc(x.id)}" style="animation-delay:${Math.min(i, 8) * 40}ms">${ring}<span class="m"><span class="pl">${esc(x.vehicle.plate || 'New vehicle')}</span><small>${esc([x.vehicle.make, x.vehicle.model].filter(Boolean).join(' '))}${x.vehicle.make ? ' · ' : ''}${x.type === 'major' ? 'Major' : 'Minor'}${pr ? ` · ${esc(x.step || '')}` : ` · ${s.rep.length} replace`} · ${esc(nm(x.techId))} · ${pr ? ago(x.updatedAt) : when(x.submittedAt)}</small></span><span class="pill p-${st}">${SL[st]}</span></button>`;
}
function startBtns() { return `<div class="start"><button class="big" data-new="minor"><b>Minor check</b><small>${itemsFor('minor').length} points · about 30 min</small></button><button class="big maj" data-new="major"><b>Major check</b><small>${itemsFor('major').length} points · about 90 min</small></button></div>`; }
function techHome() {
  const mine = Object.values(DB.insp).filter(x => x.techId === me().id).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const dr = LS.get('fp_draft', null), ret = mine.filter(x => statusOf(x) === 'returned'), prog = mine.filter(x => statusOf(x) === 'progress' && (!dr || dr.id !== x.id));
  const today = mine.filter(x => isToday(x.submittedAt));
  return `<div class="top"><div class="wrap"><p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Hello, ${esc(me().name.split(' ')[0])}</h1><p>${today.length} inspections submitted today.</p>${startBtns()}</div></div>
  <div class="wrap">
  ${dr ? `<h2 class="sec">Continue</h2><button class="row" data-resume><span class="sc" style="border-color:var(--acc);color:var(--acc);font-size:13px">${pctOf(dr)}%</span><span class="m"><span class="pl">${esc(dr.vehicle.plate || 'Unsaved draft')}</span><small>${dr.type === 'major' ? 'Major' : 'Minor'} check · tap to continue</small></span><span class="pill p-draft">Draft</span></button>` : ''}
  ${ret.length ? `<h2 class="sec">Returned to you</h2>${ret.map(rowHTML).join('')}` : ''}
  ${prog.length ? `<h2 class="sec">In progress on another device</h2>${prog.map(rowHTML).join('')}` : ''}
  <h2 class="sec">My recent inspections</h2>
  ${mine.filter(x => x.status === 'submitted').slice(0, 10).map(rowHTML).join('') || '<div class="empty">Nothing yet. Start a minor or major check above.</div>'}
  <div style="height:30px"></div></div>`;
}
function jobsHTML() {
  const term = jobsQ.trim().toLowerCase();
  const all = Object.values(DB.insp).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cnt = s => all.filter(x => statusOf(x) === s).length;
  const list = all.filter(x => (jobsTab === 'all' || statusOf(x) === jobsTab) && (!term || [x.vehicle.plate, x.vehicle.make, x.vehicle.model, x.owner.name, x.owner.phone, jobNo(x)].join(' ').toLowerCase().includes(term)));
  const tabs = [['all', 'All'], ['progress', 'In progress'], ['pending', 'Awaiting'], ['approved', 'Approved'], ['returned', 'Returned'], ['completed', 'Completed']];
  return `<div class="top"><div class="wrap"><h1>Jobs</h1><p>${isMgr() ? 'Every inspection in the workshop.' : 'Your inspections.'} ${all.length} in total.</p></div></div>
  <div class="wrap"><div class="srch"><input type="search" id="jq" placeholder="Search plate, owner, phone or job no." value="${esc(jobsQ)}" aria-label="Search jobs"></div>
  <div class="tabs">${tabs.map(([k, l]) => `<button data-jt="${k}" class="${jobsTab === k ? 'on' : ''}">${l}${k !== 'all' ? ` (${cnt(k)})` : ''}</button>`).join('')}</div>
  ${list.length ? list.slice(0, 200).map(rowHTML).join('') : '<div class="empty">No jobs match.</div>'}
  <div class="acts" style="margin:18px 0 30px"><button class="btn" data-blank="minor">Blank minor checklist (PDF)</button><button class="btn" data-blank="major">Blank major checklist (PDF)</button></div></div>`;
}

/* ---------- wizard ---------- */
const wizSteps = () => ['veh', ...secsFor(D.type).map(s => s.id), 'sum'];
const stepName = k => k === 'veh' ? 'Vehicle & owner' : k === 'sum' ? 'Summary & submit' : SEC[k].n;
const g = p => p.split('.').reduce((o, k) => o == null ? o : o[k], D) ?? '';
const pctOf = x => { const s = summarize(x); return Math.round(s.done / s.total * 100); };
function newDraft(type) {
  D = { id: newId().replace(/-/g, '').slice(0, 16), rev: 0, type, createdAt: Date.now(), techId: me().id, vehicle: { plate: '', make: '', model: '', year: '', vin: '', odo: '', fuel: 'Petrol' }, owner: { name: '', phone: '', email: '' }, items: {}, photos: {}, notes: '', confirm: false };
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
  if (k === 'veh') body = vehHTML(); else if (k === 'sum') body = sumHTML(); else body = `<h2>${SEC[k].n}</h2><p class="note-s">Enter the reading. Wear % and the action are worked out for you.</p>` + SEC[k].items.filter(i => inType(i, D.type)).map(cardHTML).join('');
  const next = stepIx < steps.length - 1 ? `Next: ${stepName(steps[stepIx + 1])}` : 'Submit for approval';
  return `<div class="wh"><div class="wrap narrow"><div class="whi"><button class="x" data-a="exit">Close</button><div class="wt"><small>${D.type === 'major' ? 'Major' : 'Minor'} check · step ${stepIx + 1} of ${steps.length}</small><b>${esc(D.vehicle.plate || 'New inspection')}</b></div><div class="ring"><svg viewBox="0 0 46 46"><circle class="bgc" cx="23" cy="23" r="19" pathLength="100"/><circle class="fg" cx="23" cy="23" r="19" pathLength="100" style="stroke-dashoffset:${100 - p}"/></svg><span>${p}%</span></div></div><nav class="chips">${chipsHTML()}</nav></div></div>
  <div class="wrap narrow"><section class="step">${body}</section></div>
  <div class="wf"><div class="wrap narrow wfi">${stepIx > 0 ? '<button data-a="prev">Back</button>' : ''}<button class="pri" data-a="${k === 'sum' ? 'submit' : 'next'}">${next}</button></div></div>`;
}
const F = (p, l, a = '', req) => `<label class="fld"><span>${l}${req ? ' <i>*</i>' : ''}</span><input data-f="${p}" value="${esc(g(p))}" ${a}></label>`;
function vehHTML() {
  return `<h2>Vehicle & owner</h2><p class="note-s">Type the VIN and the year and make fill in by themselves. The owner's mobile is where the approved report goes.</p>
  <div class="box"><h3>Inspection type</h3><div class="types"><button data-type="minor" class="${D.type === 'minor' ? 'on' : ''}"><b>Minor</b><small>${itemsFor('minor').length} points · tyres, brakes, fluids, battery, lights</small></button><button data-type="major" class="${D.type === 'major' ? 'on' : ''}"><b>Major</b><small>${itemsFor('major').length} points · adds underbody, suspension, intervals, road test</small></button></div></div>
  <div class="box"><h3>Vehicle</h3><div class="g2">${F('vehicle.plate', 'Plate number', 'autocapitalize="characters"', 1)}${F('vehicle.odo', 'Odometer (km)', 'inputmode="numeric"', 1)}</div>
  ${F('vehicle.vin', 'VIN (17 characters)', 'maxlength="17" autocapitalize="characters"')}
  <div class="g2">${F('vehicle.make', 'Make')}${F('vehicle.model', 'Model')}${F('vehicle.year', 'Model year', 'inputmode="numeric"')}<label class="fld"><span>Fuel</span><select data-f="vehicle.fuel">${['Petrol', 'Diesel', 'Hybrid', 'Electric'].map(f => `<option ${D.vehicle.fuel === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label></div></div>
  <div class="box"><h3>Owner</h3>${F('owner.name', 'Owner name', 'autocomplete="off"', 1)}<div class="g2">${F('owner.phone', 'Mobile (WhatsApp)', 'inputmode="tel" placeholder="05x xxx xxxx"', 1)}${F('owner.email', 'Email', 'inputmode="email"')}</div></div>`;
}
function ctlHTML(it, val) {
  const v = val.v ?? '';
  if (it.k === 'c') return `<div class="chk">${Object.entries(CHK).map(([c, l]) => `<button data-v="${c}" class="${v === c ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (it.k === 's') return `<input type="range" min="0" max="100" step="5" value="${v === '' ? 0 : esc(v)}" aria-label="Wear percent"><div class="q">${[0, 25, 50, 75, 100].map(q => `<button data-q="${q}">${q} %</button>`).join('')}</div>`;
  const u = it.k === 'i' ? 'km' : it.u, st = it.k === 'i' ? 1000 : it.st;
  return `<div class="num"><button data-s="-1" aria-label="Decrease">−</button><input type="number" inputmode="decimal" step="${st}" value="${esc(v)}" placeholder="${it.k === 'i' ? 'km at last change' : 'reading'}" aria-label="${esc(it.n)}"><span class="u">${u}</span><button data-s="1" aria-label="Increase">+</button></div>${it.k === 'i' ? '<div class="hint">Odometer when last replaced. <button class="mini" data-a="orig">Never replaced</button> <span class="due"></span></div>' : ''}`;
}
function cardHTML(it, i) {
  const val = D.items[it.id] || {}, e = ev(it, val, +D.vehicle.odo);
  return `<div class="it ${e ? 'st-' + e.st : ''}" data-id="${it.id}" style="animation-delay:${i * 35}ms"><div class="ith"><div class="nm"><b>${esc(it.n)}</b><small>${esc(spec(it))}</small></div><div class="gauge"><svg viewBox="0 0 64 36"><path class="gt" d="M6 32 A26 26 0 0 1 58 32" pathLength="100"/><path class="gv" d="M6 32 A26 26 0 0 1 58 32" pathLength="100"/></svg><span>–</span></div></div>
  <div class="ctl">${ctlHTML(it, val)}</div>
  <div class="itf"><span class="chip"></span><span class="act"></span><button class="mini ${val.na ? 'on' : ''}" data-a="na">N/A</button><button class="mini" data-a="note">Note</button><label class="mini">Photo<input type="file" accept="image/*" capture="environment" hidden></label></div>
  <textarea class="note" placeholder="Note for manager and owner" ${val.note ? '' : 'hidden'}>${esc(val.note || '')}</textarea>
  <img class="ph" alt="Photo of ${esc(it.n)}" ${D.photos[it.id] ? `src="${D.photos[it.id]}"` : 'hidden'}></div>`;
}
function updateCard(id, anim) {
  const it = BY[id], c = $(`.it[data-id="${id}"]`); if (!c) return;
  const val = D.items[id] || {}, e = ev(it, val, +D.vehicle.odo);
  c.className = 'it' + (e ? ' st-' + e.st : '');
  const gv = c.querySelector('.gv'), gs = c.querySelector('.gauge span'), ch = c.querySelector('.chip');
  const w = e && e.w != null ? e.w : 0;
  const apply = () => { gv.style.strokeDashoffset = 100 - w; gv.style.stroke = e ? ST[e.st].c : 'var(--line)'; };
  anim ? requestAnimationFrame(() => requestAnimationFrame(apply)) : apply();
  gs.textContent = !e ? '–' : e.st === 'na' ? 'N/A' : it.k === 'r' ? (e.w === 0 ? 'In spec' : 'Out') : Math.round(e.w) + '%';
  gs.style.color = e ? ST[e.st].c : '';
  ch.textContent = e ? ST[e.st].t : 'Not set'; ch.className = 'chip' + (e && e.st !== 'na' ? ' c-' + e.st : '');
  c.querySelector('.act').textContent = action(it, e);
  c.querySelector('[data-a=na]').classList.toggle('on', !!val.na);
  const due = c.querySelector('.due'); if (due) due.textContent = val.v !== '' && val.v != null && !val.na ? `Due at ${fmt(+val.v + it.iv)} km` : '';
}
function updateHead() { const p = pctOf(D), r = $('.ring .fg'); if (r) { r.style.strokeDashoffset = 100 - p; $('.ring span').textContent = p + '%'; } const n = $('.chips'); if (n) n.innerHTML = chipsHTML(); }
function afterWiz() { animate(); $$('.it').forEach(c => updateCard(c.dataset.id, true)); const on = $('.chips .on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }
function setVal(id, patch) { D.items[id] = { ...(D.items[id] || {}), ...patch }; updateCard(id); updateHead(); saveDraft(); }
function sumHTML() {
  const s = summarize(D), miss = s.rows.filter(r => !r.e);
  return `<h2>Summary & submit</h2><div class="box"><div class="hero2">${dialHTML(s.score)}<div>${tallyHTML(s)}<p class="note-s">${s.done} of ${s.total} checks done${s.na ? ` · ${s.na} not applicable` : ''}.</p></div></div></div>
  ${miss.length ? `<div class="box"><h3>${miss.length} checks still open</h3>${miss.slice(0, 14).map(r => `<button class="mini" data-jump="${r.it.sec}" style="margin:0 6px 6px 0">${esc(r.it.n)}</button>`).join('')}</div>` : ''}
  ${s.rep.length + s.mon.length ? `<div class="box"><h3>Needs attention</h3>${[...s.rep, ...s.mon].map(r => `<div class="fi"><div class="m"><b>${esc(r.it.n)}</b><small>${esc(reading(r.it, r.val, +D.vehicle.odo))} · ${esc(spec(r.it))}</small><div class="bar"><i data-w="${Math.round(r.e.w)}" style="background:${ST[r.e.st].c}"></i></div></div><span class="chip c-${r.e.st}">${ST[r.e.st].t}</span></div>`).join('')}</div>` : ''}
  <label class="fld"><span>General notes for the manager</span><textarea id="gnotes" placeholder="Customer concerns, extra findings…">${esc(D.notes)}</textarea></label>
  <label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="conf" ${D.confirm ? 'checked' : ''} style="width:24px;height:24px;flex:none"> <span>I confirm these readings were taken on this vehicle today.</span></label>`;
}
const tallyHTML = s => `<div class="tally"><div style="background:var(--rep)"><b>${s.rep.length}</b><span>Replace</span></div><div style="background:var(--mon)"><b>${s.mon.length}</b><span>Monitor</span></div><div style="background:var(--ok)"><b>${s.ok}</b><span>Good</span></div></div>`;
const dialHTML = sc => `<div class="dial"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="var(--line)" pathLength="100"/><circle class="fg" cx="60" cy="60" r="50" stroke="${scoreCol(sc)}" pathLength="100" data-v="${sc}"/></svg><div><b data-count="${sc}">0</b><small>health score</small></div></div>`;
function labelStacks() { $$('table.stack').forEach(tb => { const hs = [...tb.querySelectorAll('thead th')].map(th => th.textContent); tb.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => td.dataset.l = hs[i] || '')); }); }
function animate() {
  labelStacks();
  requestAnimationFrame(() => requestAnimationFrame(() => { $$('.dial .fg').forEach(c => c.style.strokeDashoffset = 100 - c.dataset.v); $$('.bar i[data-w]').forEach(b => b.style.width = b.dataset.w + '%'); }));
  const rm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  $$('[data-count]').forEach(b => { const to = +b.dataset.count, t0 = performance.now(); const f = t => { const k = rm ? 1 : Math.min(1, (t - t0) / 1100); b.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); });
}
function validVeh() { let ok = true; ['vehicle.plate', 'vehicle.odo', 'owner.name', 'owner.phone'].forEach(p => { const bad = !String(g(p)).trim(); const el = $(`[data-f="${p}"]`); if (el) el.classList.toggle('bad', bad); if (bad) ok = false; }); if (!ok) toast('Fill in the fields marked *'); return ok; }
async function submit() {
  const s = summarize(D);
  if (s.done < s.total) return toast(`${s.total - s.done} checks still open`);
  if (!D.confirm) return toast('Tick the confirmation first');
  const btn = $('[data-a=submit]'); btn.disabled = true; btn.textContent = 'Sending…';
  clearTimeout(syncT); clearTimeout(saveT);
  const doc = { id: D.id, rev: (D.rev || 0) + 1, type: D.type, status: 'submitted', progress: 100, step: 'Submitted', createdAt: D.createdAt, submittedAt: Date.now(), vehicle: D.vehicle, owner: D.owner, items: D.items, notes: D.notes, photoIds: Object.keys(D.photos), techId: D.techId || me().id };
  try { await data.saveInspection(doc, D.photos); LS.del('fp_draft'); curId = doc.id; D = null; go('done'); }
  catch (e) { btn.disabled = false; btn.textContent = 'Submit for approval'; toast('Could not send. Check your connection and try again.'); }
}
function doneHTML() { const x = DB.insp[curId]; return `<div class="wrap done"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="48"/><path d="M38 62 L54 77 L84 45"/></svg><h2 style="font-size:28px;margin:10px 0 4px">Sent for approval</h2><p class="note-s">${x ? `Job ${jobNo(x)} · ${esc(x.vehicle.plate)}` : ''}<br>The manager sees it on their dashboard now.</p><div class="acts" style="justify-content:center;margin-top:20px"><button class="btn pri" data-new="minor">New minor check</button><button class="btn" data-new="major">New major check</button><button class="btn" data-go="home">Home</button></div></div>`; }

/* ---------- review, approval, report ---------- */
function partsFor(itemId) { const all = Object.values(DB.parts); return { match: all.filter(p => p.links.includes(itemId)), other: all.filter(p => !p.links.includes(itemId)) }; }
function initSel(x, flags) {
  if (PSEL[x.id]) return;
  const a = curAppr(x), sel = PSEL[x.id] = {}, est = EST[x.id];
  if (a && a.parts) a.parts.forEach(l => sel[l.item_id] = { partId: l.part_id, qty: l.qty });
  else flags.forEach(r => { if (r.e.st !== 'rep') return; const { match } = partsFor(r.it.id); const p = match.sort((a1, b1) => (b1.qty - b1.reserved) - (a1.qty - a1.reserved))[0]; if (p) { sel[r.it.id] = { partId: p.id, qty: p.defQty }; if (est[r.it.id] == null) est[r.it.id] = +(p.price * p.defQty).toFixed(2); } });
}
function detailHTML() {
  const x = DB.insp[curId]; if (!x) return `<div class="wrap" style="padding:40px 16px"><p>This inspection isn't available.</p><button class="btn" data-go="jobs">Back to jobs</button></div>`;
  const s = summarize(x), st = statusOf(x), a = curAppr(x), odo = +x.vehicle.odo, edit = isMgr() && st === 'pending', cur = esc(DB.settings.cur);
  EST[x.id] = EST[x.id] || { ...((a && a.est) || {}) }; CMT[x.id] = CMT[x.id] ?? ((a && a.comment) || '');
  const flags = [...s.rep, ...s.mon];
  const prog = st === 'progress';
  if (!prog) initSel(x, flags); const sel = PSEL[x.id] || {};
  const total = Object.values(EST[x.id]).reduce((t, v) => t + (+v || 0), 0);
  const partLine = r => {
    const ps = sel[r.it.id] || {}, p = DB.parts[ps.partId];
    if (edit) { const { match, other } = partsFor(r.it.id); const free = p ? p.qty - p.reserved : 0; const opt = q => `<option value="${esc(q.id)}" ${ps.partId === q.id ? 'selected' : ''}>${esc(q.name)} · ${cur} ${fmt(q.price, 2)} · ${+(q.qty - q.reserved).toFixed(2)} ${esc(q.unit)} free</option>`;
      return `<div class="link"><div><label>Part from stock</label><select data-part="${r.it.id}"><option value="">No part</option>${match.length ? `<optgroup label="Suggested">${match.map(opt).join('')}</optgroup>` : ''}${other.length ? `<optgroup label="All stock">${other.map(opt).join('')}</optgroup>` : ''}</select></div><div><label>Qty${p ? ` (${esc(p.unit)})` : ''}</label><input data-pq="${r.it.id}" inputmode="decimal" value="${esc(ps.qty ?? '')}" ${p ? '' : 'disabled'}></div><div class="e"><label>Estimate ${cur}</label><input data-est="${r.it.id}" inputmode="decimal" value="${esc(EST[x.id][r.it.id] ?? '')}"></div></div>${p && +ps.qty > free ? `<div class="warn">Only ${+free.toFixed(2)} ${esc(p.unit)} free: order more from Inventory.</div>` : ''}`; }
    return `${p ? `<small>Part: ${esc(p.name)} × ${ps.qty}</small>` : ''}${EST[x.id][r.it.id] ? `<small>Estimate ${cur} ${fmt(EST[x.id][r.it.id], 2)}</small>` : ''}`;
  };
  return `<div class="top"><div class="wrap narrow"><button class="x" data-go="jobs">Back</button><h1 style="margin-top:12px">${esc(x.vehicle.plate || 'New vehicle')}</h1><p>${esc([x.vehicle.year, x.vehicle.make, x.vehicle.model].filter(Boolean).join(' '))} · ${x.type === 'major' ? 'Major' : 'Minor'} check · Job ${jobNo(x)}</p><p style="margin-top:8px"><span class="pill p-${st}">${SL[st]}</span></p></div></div>
  <div class="wrap narrow">
  ${prog ? `<div class="box"><h3><span class="dot"></span> ${esc(nm(x.techId))} is on “${esc(x.step || 'Vehicle & owner')}”</h3><div class="bar" style="height:12px"><i data-w="${x.progress || 0}" style="background:var(--acc)"></i></div><p class="note-s">${x.progress || 0}% done · updated ${ago(x.updatedAt)}. Readings so far are below; this page updates live.</p>${x.techId === me().id ? '<button class="btn pri" data-a="resume-server">Continue this inspection</button>' : ''}</div>` : ''}
  <div class="box"><div class="hero2">${dialHTML(s.score)}<div>${tallyHTML(s)}
  <div class="kv" style="margin-top:12px"><span>Owner</span><b>${esc(x.owner.name)}</b><span>Mobile</span><b>${esc(x.owner.phone)}</b><span>Odometer</span><b>${fmt(odo)} km</b><span>Technician</span><b>${esc(nm(x.techId))}${x.submittedAt ? ' · ' + when(x.submittedAt) : ''}</b>${a ? `<span>${a.decision === 'approved' ? 'Approved' : 'Returned'}</span><b>${esc(nm(a.by))} · ${when(a.at)}</b>` : ''}${a && a.completedAt ? `<span>Completed</span><b>${when(a.completedAt)}</b>` : ''}</div></div></div></div>
  ${a && a.decision === 'returned' ? `<div class="box" style="border-color:var(--rep)"><h3>Manager's note</h3><p style="margin:0">${esc(a.comment)}</p></div>` : ''}
  ${x.notes ? `<div class="box"><h3>Technician notes</h3><p style="margin:0;white-space:pre-wrap">${esc(x.notes)}</p></div>` : ''}
  <div class="box"><h3>${flags.length ? `${flags.length} items need attention` : prog ? 'Nothing flagged yet' : 'Nothing needs attention'}</h3>${flags.map(r => `<div class="fi"><div class="m"><b>${esc(r.it.n)}</b><small>${esc(reading(r.it, r.val, odo))} · ${esc(spec(r.it))}</small><small>${esc(action(r.it, r.e))}${r.val.note ? ` · “${esc(r.val.note)}”` : ''}</small><div class="bar"><i data-w="${Math.round(r.e.w)}" style="background:${ST[r.e.st].c}"></i></div>${(x.photoIds || []).includes(r.it.id) ? `<img data-ph="${esc(x.id + '__' + r.it.id)}" alt="Photo of ${esc(r.it.n)}" hidden>` : ''}${prog ? '' : partLine(r)}</div><span class="chip c-${r.e.st}">${ST[r.e.st].t}</span></div>`).join('')}
  ${flags.length && !prog ? `<p style="text-align:right;margin:10px 0 0">Total estimate <b id="tot">${cur} ${fmt(total, 2)}</b></p>` : ''}</div>
  <details class="box"><summary style="cursor:pointer;font-weight:600">All ${s.total} checks</summary><table class="t stack" style="margin-top:10px"><thead><tr><th>Check</th><th>Reading</th><th class="r">Wear</th><th>Status</th></tr></thead><tbody>${s.rows.map(r => `<tr><td>${esc(r.it.n)}</td><td>${esc(reading(r.it, r.val, odo))}</td><td class="r">${r.e && r.e.w != null ? Math.round(r.e.w) + ' %' : '–'}</td><td>${r.e ? `<span class="chip ${r.e.st !== 'na' ? 'c-' + r.e.st : ''}">${ST[r.e.st].t}</span>` : ''}</td></tr>`).join('')}</tbody></table></details>
  ${edit ? `<div class="box"><h3>Decision</h3><label class="fld"><span>Note to owner (printed on the report), or the reason for returning</span><textarea id="cmt">${esc(CMT[x.id])}</textarea></label><div class="acts"><button class="btn okb" data-a="approve">Approve & send to owner</button><button class="btn danger" data-a="return">Return to technician</button></div><p class="note-s">Approving reserves the selected parts in stock and builds the PDF report.</p></div>` : ''}
  ${st === 'approved' || st === 'completed' ? reportActs(x, s) : ''}
  ${st === 'returned' && x.techId === me().id ? '<div class="box"><button class="btn pri" data-a="fix">Fix & resubmit</button></div>' : ''}
  <div style="height:40px"></div></div>`;
}
function waNum(p) { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.length === 10 && d.startsWith('05')) d = '971' + d.slice(1); return d; }
function ownerMsg(x, s) {
  const a = curAppr(x) || {}, total = Object.values(a.est || {}).reduce((t, v) => t + (+v || 0), 0);
  return `Dear ${x.owner.name}, the ${x.type} inspection of your ${[x.vehicle.make, x.vehicle.model].filter(Boolean).join(' ') || 'vehicle'} (${x.vehicle.plate}) is complete.\nHealth score: ${s.score}/100\nReplace now: ${s.rep.length ? s.rep.map(r => r.it.n).join(', ') : 'none'}\nMonitor: ${s.mon.length ? s.mon.map(r => r.it.n).join(', ') : 'none'}${total ? `\nEstimated total: ${DB.settings.cur} ${fmt(total, 2)}` : ''}${a.comment ? `\n\n${a.comment}` : ''}\n\nFull report attached (PDF). Job ${jobNo(x)}.\n${DB.settings.workshop}${DB.settings.phone ? ' · ' + DB.settings.phone : ''}`;
}
function reportActs(x, s) {
  const n = waNum(x.owner.phone), msg = ownerMsg(x, s), a = curAppr(x);
  const parts = (a.parts || []).map(l => { const p = DB.parts[l.part_id]; return p ? `${esc(p.name)} × ${l.qty} ${esc(p.unit)}` : ''; }).filter(Boolean);
  return `<div class="box"><h3>Send to owner</h3><div class="acts"><button class="btn pri" data-a="pdf">Send PDF report</button>${n ? `<a class="btn okb" href="https://wa.me/${n}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp message</a>` : ''}<button class="btn" data-a="copymsg">Copy message</button></div><p class="note-s">On a phone, Send PDF report opens the share sheet with the PDF attached: choose WhatsApp and ${esc(x.owner.name.split(' ')[0] || 'the owner')}. On a computer it downloads the PDF.${x.owner.email ? ` Email: ${esc(x.owner.email)}` : ''}</p></div>
  ${parts.length || isMgr() ? `<div class="box"><h3>Parts for this job</h3>${parts.length ? `<p style="margin:0 0 10px">${parts.join('<br>')}</p>` : '<p class="note-s" style="margin-top:0">No parts were reserved.</p>'}${isMgr() && !a.completedAt ? `<button class="btn" data-a="complete">Mark job completed${parts.length ? ' (takes parts out of stock)' : ''}</button>` : a.completedAt ? `<p class="note-s">Completed ${when(a.completedAt)}.</p>` : ''}</div>` : ''}`;
}
function afterDetail() { $$('img[data-ph]').forEach(async im => { const d = await data.getPhoto(im.dataset.ph); if (d) { im.src = d; im.hidden = false; } }); }
async function decide(dec, btn) {
  const x = DB.insp[curId], c = (CMT[x.id] || '').trim();
  if (dec === 'returned' && !c) { toast('Add a reason so the technician knows what to fix'); $('#cmt').focus(); return; }
  const est = {}; Object.entries(EST[x.id]).forEach(([k, v]) => { if (v !== '' && v != null && isFinite(+v)) est[k] = +v; });
  const parts = Object.entries(PSEL[x.id] || {}).filter(([, v]) => v.partId && +v.qty > 0).map(([item_id, v]) => ({ item_id, part_id: v.partId, qty: +v.qty }));
  if (btn) btn.disabled = true;
  try { await data.decide(x.id, x.rev, dec, c, est, dec === 'approved' ? parts : []); }
  catch (e) { if (btn) btn.disabled = false; return toast(e && e.message ? e.message : 'Could not save the decision'); }
  delete PSEL[x.id]; render(); window.scrollTo(0, 0);
  toast(dec === 'approved' ? 'Approved. Tap “Send PDF report” to send it to the owner.' : 'Returned to the technician');
}
async function sendPDF(x) {
  if (!window.jspdf) return toast('PDF tools are still loading, try again in a moment');
  toast('Building the PDF…');
  try {
    const blob = await buildReport(x, nm), s = summarize(x);
    const r = await deliver(blob, `Inspection ${x.vehicle.plate} ${jobNo(x)}.pdf`.replace(/[^\w .-]/g, ''), ownerMsg(x, s));
    toast(r === 'shared' ? 'Shared' : r === 'cancelled' ? 'Cancelled' : 'PDF downloaded');
  } catch (e) { toast('Could not build the PDF'); }
}

/* ---------- team & account ---------- */
function teamHTML() {
  const ppl = Object.values(DB.profiles).sort((a, b) => (a.role > b.role ? 1 : -1) || a.name.localeCompare(b.name));
  const link = location.href.split('#')[0].replace(/[^/]*$/, '') + 'app.html';
  return `<div class="top"><div class="wrap narrow"><h1>${isMgr() ? 'Team & settings' : 'Account'}</h1><p>${esc(me().email || '')}</p></div></div><div class="wrap narrow">
  ${isMgr() ? `<div class="box"><h3>People</h3>${ppl.map(p => `<div class="fi"><div class="m"><b>${esc(p.name)}</b><small>${esc(p.email || '')}</small></div>${p.id === me().id || isDemo() ? `<span class="pill p-${p.role === 'manager' ? 'approved' : 'pending'}">${p.role}</span>` : `<select data-role-of="${esc(p.id)}" style="min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--card);padding:4px 8px"><option value="technician" ${p.role === 'technician' ? 'selected' : ''}>Technician</option><option value="manager" ${p.role === 'manager' ? 'selected' : ''}>Manager</option></select>`}</div>`).join('')}
   <p class="note-s">To add a technician, send them this link. They create an account and join as a technician: <b style="word-break:break-all">${esc(link)}</b></p><button class="btn" data-a="copylink">Copy link</button></div>
  <div class="box"><h3>Workshop details on reports</h3><div class="g2"><label class="fld"><span>Workshop name</span><input data-set="workshop" value="${esc(DB.settings.workshop)}"></label><label class="fld"><span>Workshop phone</span><input data-set="phone" value="${esc(DB.settings.phone)}" inputmode="tel"></label><label class="fld"><span>Currency</span><input data-set="cur" value="${esc(DB.settings.cur)}" maxlength="4"></label></div><button class="btn pri" data-a="saveset">Save</button></div>` : ''}
  ${!isDemo() ? '<div class="box"><h3>Change password</h3><label class="fld"><span>New password</span><input type="password" id="npw" autocomplete="new-password" minlength="6"></label><button class="btn" data-a="pw">Update password</button></div>' : ''}
  <div class="box"><button class="btn danger" data-a="signout">Sign out</button></div><div style="height:30px"></div></div>`;
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('button,[data-open]'); if (!t || !me()) return;
  const d = t.dataset, card = t.closest('.it'), id = card && card.dataset.id;
  if (view === 'inv' && d.iv) { await inv.click(t, d); return; }
  if (d.go) { const [v, f] = d.go.split(':'); if (v === 'jobs' && f) jobsTab = f; if (v === 'inv') inv.reset(); return go(v); }
  if (d.new) return newDraft(d.new);
  if ('resume' in d) { D = LS.get('fp_draft', null); if (!D) return; stepIx = D.step || 0; return go('wiz'); }
  if (d.open) { const x = DB.insp[d.open]; if (x && statusOf(x) === 'progress' && x.techId === me().id) { const dr = LS.get('fp_draft', null); if (dr && dr.id === x.id) { D = dr; stepIx = D.step || 0; return go('wiz'); } } curId = d.open; return go('detail'); }
  if (d.jt) { jobsTab = d.jt; return render(); }
  if (d.role) { data.setDemoRole(d.role); return go('home'); }
  if (d.blank) { if (!window.jspdf) return toast('PDF tools are still loading'); const r = await deliver(buildBlank(d.blank), `${d.blank === 'major' ? 'Major' : 'Minor'} inspection checklist.pdf`, 'Inspection checklist'); return toast(r === 'cancelled' ? 'Cancelled' : 'Checklist ready'); }
  if (d.step !== undefined) { if (stepIx === 0 && +d.step > 0 && !validVeh()) return; stepIx = +d.step; saveDraft(); render(); return window.scrollTo(0, 0); }
  if (d.jump) { stepIx = wizSteps().indexOf(d.jump); render(); return window.scrollTo(0, 0); }
  if (d.type && view === 'wiz') { D.type = d.type; saveDraft(); return render(); }
  if (card && d.v) { setVal(id, { v: d.v, na: false }); card.querySelectorAll('.chk button').forEach(b => b.classList.toggle('on', b === t)); return; }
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
    case 'approve': return decide('approved', t);
    case 'return': return decide('returned', t);
    case 'pdf': return sendPDF(DB.insp[curId]);
    case 'copymsg': { const x = DB.insp[curId]; try { await navigator.clipboard.writeText(ownerMsg(x, summarize(x))); toast('Message copied'); } catch (er) { toast('Copy is not allowed here'); } return; }
    case 'complete': try { t.disabled = true; await data.completeJob(curId); toast('Job completed'); } catch (er) { t.disabled = false; toast(er.message || 'Could not complete'); } return;
    case 'fix': case 'resume-server': { const x = DB.insp[curId]; D = { ...structuredClone(x), photos: {}, confirm: false, techId: x.techId }; delete D.status; stepIx = 0; for (const pid of x.photoIds || []) { const p = await data.getPhoto(x.id + '__' + pid); if (p) D.photos[pid] = p; } saveDraft(); return go('wiz'); }
    case 'saveset': { const n = {}; $$('[data-set]').forEach(i => n[i.dataset.set] = i.value.trim()); try { await data.saveSettings(n); toast('Saved'); } catch (er) { toast(er.message || 'Could not save'); } return; }
    case 'copylink': try { await navigator.clipboard.writeText(location.href.split('#')[0]); toast('Link copied'); } catch (er) { toast('Copy is not allowed here'); } return;
    case 'pw': { const v = $('#npw').value; if (v.length < 6) return toast('At least 6 characters'); try { await data.updatePw(v); toast('Password updated'); $('#npw').value = ''; } catch (er) { toast(er.message); } return; }
    case 'signout': await data.signOut(); authMode = 'in'; view = 'home'; return renderLogin();
  }
});
document.addEventListener('input', e => {
  const t = e.target; if (!me()) return;
  if (view === 'inv' && inv.input(t)) return;
  if (t.id === 'jq') { jobsQ = t.value; const pos = t.selectionStart; render(); const n = $('#jq'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { } return; }
  const card = t.closest('.it');
  if (t.dataset.f) {
    const [o, k] = t.dataset.f.split('.'); D[o][k] = t.value; t.classList.remove('bad');
    if (k === 'vin') { t.value = t.value.toUpperCase(); D.vehicle.vin = t.value; const vi = vinInfo(t.value); ['year', 'make'].forEach(f => { if (vi[f] && !D.vehicle[f]) { D.vehicle[f] = String(vi[f]); const el = $(`[data-f="vehicle.${f}"]`); if (el) el.value = vi[f]; } }); }
    if (k === 'plate') { const b = $('.wt b'); if (b) b.textContent = t.value || 'New inspection'; }
    if (k === 'odo') updateHead();
    return saveDraft();
  }
  if (card) { const id = card.dataset.id; if (t.matches('textarea')) { D.items[id] = { ...(D.items[id] || {}), note: t.value }; return saveDraft(); } if (t.matches('input[type=number],input[type=range]')) return setVal(id, { v: t.value, na: false }); }
  if (t.id === 'gnotes') { D.notes = t.value; return saveDraft(); }
  if (t.id === 'conf') { D.confirm = t.checked; return saveDraft(); }
  if (t.id === 'cmt') { CMT[curId] = t.value; return; }
  const totUpd = () => { const el = $('#tot'); if (el) el.textContent = `${DB.settings.cur} ${fmt(Object.values(EST[curId]).reduce((a, v) => a + (+v || 0), 0), 2)}`; };
  if (t.dataset.est) { EST[curId][t.dataset.est] = t.value; return totUpd(); }
  if (t.dataset.pq) { const sel = PSEL[curId][t.dataset.pq]; sel.qty = t.value; const p = DB.parts[sel.partId]; if (p) { EST[curId][t.dataset.pq] = +(p.price * (+t.value || 0)).toFixed(2); const ei = $(`[data-est="${t.dataset.pq}"]`); if (ei) ei.value = EST[curId][t.dataset.pq]; totUpd(); } return; }
  if (t.dataset.part != null) { const iid = t.dataset.part, p = DB.parts[t.value]; PSEL[curId][iid] = p ? { partId: p.id, qty: p.defQty } : {}; if (p) EST[curId][iid] = +(p.price * p.defQty).toFixed(2); render(); return; }
});
document.addEventListener('change', async e => {
  const t = e.target; if (!me()) return;
  if (t.id === 'conf') { D.confirm = t.checked; return saveDraft(); }
  if (t.dataset.roleOf) { try { await data.setRole(t.dataset.roleOf, t.value); toast('Role updated'); } catch (er) { toast(er.message || 'Could not change role'); } return; }
  if (t.type !== 'file' || !t.files[0]) return;
  const card = t.closest('.it'), id = card.dataset.id;
  try { const d = await compress(t.files[0]); D.photos[id] = d; const im = card.querySelector('img.ph'); im.src = d; im.hidden = false; saveDraft(); toast('Photo added'); } catch (er) { toast('Could not read that photo'); }
});
function compress(f) { return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(f); img.onload = () => { const k = Math.min(1, 720 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); let q = .7, d = c.toDataURL('image/jpeg', q); while (d.length > 110000 && q > .3) { q -= .1; d = c.toDataURL('image/jpeg', q); } res(d); }; img.onerror = rej; img.src = u; }); }

/* ---------- boot ---------- */
(async () => {
  await data.init();
  let u = null; try { u = await data.session(); } catch (e) { }
  if (u) enter(); else renderLogin();
})();
