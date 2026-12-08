// Admin → Workshops: add and edit workshops, and set each workshop's checklist and inventory categories.
import * as data from './data.js?v=202612081556';
import { DB } from './data.js?v=202612081556';
import { esc, SECTIONS, defaultChecklist, itName, secName, spec, unitL, itemsFor, applyChecklist, summarize, newId } from './checklist.js?v=202612081556';
import { DEF_CATS } from './inventory.js?v=202612081556';
import { buildReport } from './pdf.js?v=202612081556';
import { t, lang } from './i18n.js?v=202612081556';

let C, sub = 'details', view = 'major', W = null, Wcats = null, open = {}, editIt = null, editBr = null, dirty = false;
export const init = c => { C = c; };
const KINDS = [['m', 'Measurement (new → limit)'], ['r', 'Range (min – max)'], ['i', 'Service interval (km)'], ['s', 'Visual wear %'], ['c', 'Pass / attention / fail']];
const UNITS = ['mm', '%', 'kPa', 'bar', 'psi', 'V', 'A', '°C', 'N·m', 'km', 'yrs', 'L', 'ml', 'Ω', 'rpm', 'dB'];
const clone = o => JSON.parse(JSON.stringify(o));
const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 6) + Math.random().toString(36).slice(2, 6);
function work() { if (!W) W = clone(SECTIONS).map(s => ({ ...s, items: s.items.map(i => { const o = { ...i }; delete o.sec; return o; }) })); return W; }
function cats() { if (!Wcats) Wcats = clone(Array.isArray(DB.settings.invCats) && DB.settings.invCats.length ? DB.settings.invCats : DEF_CATS); return Wcats; }
export const reset = () => { W = null; Wcats = null; editIt = null; dirty = false; };
const inV = i => view === 'major' || i.l === 1;

/* ---------- workshop switcher (shown to admins at the top of their pages) ---------- */
export function switcher() {
  const bs = Object.values(DB.branches); if (!C.isAdmin() || !bs.length) return '';
  return `<label class="brsw"><span>${t('Workshop')}</span><select data-su="branch" aria-label="${t('Workshop')}">${bs.sort((a, b) => (a.id === 'main' ? -1 : b.id === 'main' ? 1 : (a.name || '').localeCompare(b.name || ''))).map(b => `<option value="${esc(b.id)}" ${b.id === data.branch() ? 'selected' : ''}>${esc(b.name || t('Workshop'))}</option>`).join('')}</select></label>`;
}

export function html() {
  const tabs = [['details', t('Workshops')], ['checklist', t('Checklist')], ['inventory', t('Inventory categories')]];
  let body = '';
  if (sub === 'details') body = detailsHTML(); else if (sub === 'checklist') body = checklistHTML(); else body = invHTML();
  return `<div class="tabs sub2">${tabs.map(([k, l]) => `<button data-su="sub" data-k="${k}" class="${sub === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  ${sub === 'details' ? '' : wsPick()}${body}`;
}

// Step 1 on the checklist and inventory tabs: choose which workshop you are setting up.
function wsPick() {
  const bs = Object.values(DB.branches), others = bs.filter(b => b.id !== data.branch());
  const what = sub === 'checklist' ? t('Then switch on the tests this workshop can use. Its technicians only see these.') : t('Then set the stock categories this workshop uses.');
  return `<div class="box wspick"><div class="wsrow"><label class="fld" style="margin:0;flex:1;min-width:200px"><span>${t('1. Choose the workshop')}</span><select data-su="branch">${bs.map(b => `<option value="${esc(b.id)}" ${b.id === data.branch() ? 'selected' : ''}>${esc(b.name || t('Workshop'))}</option>`).join('')}</select></label>
   ${sub === 'checklist' && others.length ? `<label class="fld" style="margin:0;min-width:200px"><span>${t('Copy the checklist from')}</span><select data-su="copyfrom"><option value="">${t('Choose a workshop…')}</option>${others.map(b => `<option value="${esc(b.id)}">${esc(b.name || '')}</option>`).join('')}</select></label>` : ''}</div>
   <p class="note-s" style="margin:8px 0 0">${t('2.')} ${what}</p></div>`;
}

/* ---------- workshops ---------- */
function brForm(b) {
  const F = (k, l, v, a = '') => `<label class="fld"><span>${t(l)}</span><input data-bf="${k}" value="${esc(v || '')}" ${a}></label>`;
  return `<div class="g2">${F('name', 'Workshop name', b.name)}${F('phone', 'Workshop phone', b.phone, 'inputmode="tel" dir="ltr"')}</div>${F('address', 'Address', b.address)}<div class="g3">${F('trn', 'TRN (VAT number)', b.trn, 'dir="ltr"')}${F('cur', 'Currency', b.cur || 'AED', 'maxlength="4" dir="ltr"')}${F('validDays', 'Prices valid for (days)', b.validDays || 14, 'inputmode="numeric" dir="ltr"')}</div>`;
}
function detailsHTML() {
  const bs = Object.values(DB.branches);
  const staff = id => Object.values(DB.profiles).filter(p => (p.branchId || 'main') === id && p.status === 'active' && p.role !== 'admin').length;
  return `<div class="brlist">${bs.map(b => `<div class="box brcard ${b.id === data.branch() ? 'cur' : ''}">
    ${editBr === b.id ? `<h3>${t('Edit workshop')}</h3>${brForm(b)}<div class="acts"><button class="btn pri" data-su="brsave" data-id="${esc(b.id)}">${t('Save')}</button><button class="btn" data-su="brcancel">${t('Cancel')}</button>${b.id !== 'main' ? `<button class="btn danger" data-su="brdel" data-id="${esc(b.id)}">${t('Delete')}</button>` : ''}</div>`
    : `<div class="brhead"><div><b>${esc(b.name || t('Workshop'))}</b>${b.id === data.branch() ? ` <span class="pill">${t('Open now')}</span>` : ''}<small>${esc([b.address, b.phone].filter(Boolean).join(' · ') || t('No address yet'))}</small><small>${t('{n} staff', { n: staff(b.id) })}</small></div>
      <div class="acts">${b.id !== data.branch() ? `<button class="btn pri" data-su="bropen" data-id="${esc(b.id)}">${t('Open')}</button>` : ''}<button class="btn" data-su="bredit" data-id="${esc(b.id)}">${t('Edit')}</button></div></div>`}</div>`).join('')}</div>
  <div class="box"><h3>${t('Add a workshop')}</h3><p class="note-s" style="margin-top:0">${t('Each workshop has its own technicians, jobs, stock, checklist and report details. You switch between them at the top.')}</p>${editBr === 'new' ? brForm({}) + `<div class="acts"><button class="btn pri" data-su="brsave" data-id="">${t('Add workshop')}</button><button class="btn" data-su="brcancel">${t('Cancel')}</button></div>` : `<button class="btn pri" data-su="bredit" data-id="new">+ ${t('Add a workshop')}</button>`}</div>`;
}

/* ---------- checklist editor ---------- */
function specLine(i) { try { return spec(i); } catch (e) { return ''; } }
function itemForm(i, sid) {
  const v = (k, d = '') => esc(i[k] ?? d);
  const show = k => ({ m: ['u', 'nw', 'lim', 'st'], r: ['u', 'min', 'max', 'st'], i: ['iv'], s: [], c: [] }[i.k || 'c'] || []).includes(k);
  const N = (k, l) => show(k) ? `<label class="fld"><span>${t(l)}</span><input data-ie="${k}" value="${v(k)}" inputmode="decimal" dir="ltr"></label>` : '';
  return `<div class="itedit" data-sid="${esc(sid)}"><div class="g2"><label class="fld"><span>${t('Test name (English)')} <i>*</i></span><input data-ie="n" value="${v('n')}"></label><label class="fld"><span>${t('Test name (Arabic)')}</span><input data-ie="ar" value="${v('ar')}" dir="rtl"></label></div>
   <div class="g2"><label class="fld"><span>${t('How it is checked')}</span><select data-ie="k">${KINDS.map(([k, l]) => `<option value="${k}" ${i.k === k ? 'selected' : ''}>${t(l)}</option>`).join('')}</select></label>
   <label class="fld"><span>${t('Include in')}</span><select data-ie="l"><option value="1" ${i.l === 1 ? 'selected' : ''}>${t('Minor and major')}</option><option value="2" ${i.l !== 1 ? 'selected' : ''}>${t('Major only')}</option></select></label></div>
   ${show('u') ? `<div class="g3"><label class="fld"><span>${t('Unit')}</span><input data-ie="u" value="${v('u')}" list="dl-units" dir="ltr"></label>${N('nw', i.k === 'm' ? 'New / best value' : '')}${N('lim', 'Replace at (limit)')}${N('min', 'Minimum')}${N('max', 'Maximum')}${N('st', 'Step (+/− buttons)')}</div>` : ''}${N('iv', 'Interval (km)')}
   <div class="g2"><label class="fld"><span>${t('Spec text (English, optional)')}</span><input data-ie="sp" value="${v('sp')}" placeholder="${esc(t('e.g. New 8 mm · Legal min 1.6 mm'))}"></label><label class="fld"><span>${t('Spec text (Arabic, optional)')}</span><input data-ie="spAr" value="${v('spAr')}" dir="rtl"></label></div>
   <div class="tiers" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div class="tl">${t('Replacement prices when this test says Replace ({c}), optional', { c: esc(DB.settings.cur || 'AED') })}</div>${[['oem', t('Original')], ['aft', t('Aftermarket')], ['used', t('Used')], ['lab', t('Labour')]].map(([k, l]) => `<label><span>${l}</span><input data-ip="${k}" value="${esc((i.pr || {})[k] ?? '')}" inputmode="decimal" dir="ltr" placeholder="–"></label>`).join('')}</div>
   <div class="acts" style="margin-top:10px"><button class="btn pri" data-su="itok">${t('Done')}</button><button class="btn" data-su="itcancel">${t('Cancel')}</button></div>
   <datalist id="dl-units">${UNITS.map(u => `<option value="${u}">`).join('')}</datalist></div>`;
}
function checklistHTML() {
  const w = work(), live = s => s.items.filter(i => !i.del && !i.off && !s.off && inV(i)).length;
  const total = w.reduce((n, s) => n + live(s), 0);
  return `<div class="box"><div class="cktop"><div class="types sm"><button data-su="view" data-k="minor" class="${view === 'minor' ? 'on' : ''}"><b>${t('Minor')}</b><small>${t('{n} tests', { n: w.reduce((n, s) => n + s.items.filter(i => !i.del && !i.off && !s.off && i.l === 1).length, 0) })}</small></button><button data-su="view" data-k="major" class="${view === 'major' ? 'on' : ''}"><b>${t('Major')}</b><small>${t('{n} tests', { n: w.reduce((n, s) => n + s.items.filter(i => !i.del && !i.off && !s.off).length, 0) })}</small></button></div>
   <div class="acts" style="margin-top:10px"><button class="btn" data-su="sample" data-l="en">📄 ${t('Sample report (English)')}</button><button class="btn" data-su="sample" data-l="ar">📄 ${t('Sample report (Arabic)')}</button></div>
   <div class="acts" style="margin-top:6px"><button class="btn" data-su="allon">${t('Switch all on')}</button><button class="btn" data-su="alloff">${t('Switch all off')}</button></div>
   <p class="note-s">${t('Tap a category to see its tests. Switch tests on or off, edit their specs, or add your own. Technicians see only what is switched on, after you save.')}</p></div>
   ${w.map((s, si) => s.del ? '' : `<div class="cksec ${s.off ? 'off' : ''}"><div class="ckh"><button class="ckname" data-su="open" data-id="${esc(s.id)}"><span class="chev">${open[s.id] ? '▾' : '▸'}</span><b>${esc(secName(s))}</b><small>${t('{n} of {m} on', { n: live(s), m: s.items.filter(i => !i.del && inV(i)).length })}</small></button>
     <div class="ckacts"><button class="btn mini" data-su="secup" data-i="${si}" aria-label="${t('Move up')}" ${si === 0 ? 'disabled' : ''}>↑</button><button class="btn mini" data-su="secren" data-id="${esc(s.id)}">${t('Rename')}</button><label class="sw"><input type="checkbox" data-su="secon" data-id="${esc(s.id)}" ${s.off ? '' : 'checked'}><span></span></label></div></div>
     ${open[s.id] ? `<div class="ckitems"><div class="acts" style="justify-content:flex-end"><button class="btn mini" data-su="secall" data-id="${esc(s.id)}" data-v="1">${t('All on')}</button><button class="btn mini" data-su="secall" data-id="${esc(s.id)}" data-v="0">${t('All off')}</button></div>${s.items.map((i, ii) => i.del || !inV(i) ? '' : editIt && editIt.sid === s.id && editIt.id === i.id ? itemForm(editIt.it, s.id) : `<div class="ckit ${i.off ? 'off' : ''}"><div class="m"><b>${esc(itName(i))}</b><small>${esc(specLine(i))} · ${i.l === 1 ? t('Minor and major') : t('Major only')}${i.pr ? ` · ${esc([['oem', t('Original')], ['aft', t('Aftermarket')], ['used', t('Used')]].filter(([k]) => +i.pr[k]).map(([k, l]) => `${l} ${i.pr[k]}`).join(' / '))}` : ''}</small></div>
       <div class="ckacts"><button class="btn mini" data-su="itup" data-sid="${esc(s.id)}" data-i="${ii}" ${ii === 0 ? 'disabled' : ''} aria-label="${t('Move up')}">↑</button><button class="btn mini" data-su="itedit" data-sid="${esc(s.id)}" data-id="${esc(i.id)}">${t('Edit')}</button>${i.custom ? `<button class="btn mini danger" data-su="itdel" data-sid="${esc(s.id)}" data-id="${esc(i.id)}">${t('Remove')}</button>` : ''}<label class="sw"><input type="checkbox" data-su="iton" data-sid="${esc(s.id)}" data-id="${esc(i.id)}" ${i.off ? '' : 'checked'}><span></span></label></div></div>`).join('')}
       ${editIt && editIt.sid === s.id && editIt.id === null ? itemForm(editIt.it, s.id) : `<button class="btn" data-su="itadd" data-sid="${esc(s.id)}">+ ${t('Add a test to {cat}', { cat: secName(s) })}</button>`}</div>` : ''}</div>`).join('')}
   <div class="box"><button class="btn" data-su="secadd">+ ${t('Add a category')}</button></div>
   <div class="savebar"><span>${dirty ? t('Unsaved changes') : t('{n} tests in this view', { n: total })}</span><button class="btn" data-su="ckdefault">${t('Reset to standard')}</button><button class="btn pri" data-su="cksave" ${dirty ? '' : 'disabled'}>${t('Save checklist')}</button></div>`;
}

/* ---------- inventory categories ---------- */
function invHTML() {
  const cs = cats();
  return `<div class="box"><h3>${t('Inventory categories')}</h3><p class="note-s" style="margin-top:0">${t('These are the tabs and categories in Inventory for this workshop.')}</p>
   ${cs.map((c, i) => c.del ? '' : `<div class="ckit ${c.off ? 'off' : ''}"><div class="g2" style="flex:1;margin:0"><input data-ic="n" data-i="${i}" value="${esc(c.n)}" aria-label="${t('Name (English)')}"><input data-ic="ar" data-i="${i}" value="${esc(c.ar || '')}" dir="rtl" placeholder="${t('Arabic name')}" aria-label="${t('Arabic name')}"></div>
     <div class="ckacts">${Object.values(DB.parts).some(p => p.category === c.id) ? '' : `<button class="btn mini danger" data-su="icdel" data-i="${i}">${t('Remove')}</button>`}<label class="sw"><input type="checkbox" data-su="icon" data-i="${i}" ${c.off ? '' : 'checked'}><span></span></label></div></div>`).join('')}
   <div class="acts" style="margin-top:10px"><button class="btn" data-su="icadd">+ ${t('Add a category')}</button></div></div>
   <div class="savebar"><span>${dirty ? t('Unsaved changes') : ''}</span><button class="btn pri" data-su="icsave" ${dirty ? '' : 'disabled'}>${t('Save categories')}</button></div>`;
}

/* ---------- events ---------- */
const findSec = id => work().find(s => s.id === id);
function readItemForm() {
  const box = document.querySelector('.itedit'); if (!box) return null;
  const it = { ...editIt.it }; box.querySelectorAll('[data-ie]').forEach(el => { it[el.dataset.ie] = el.value.trim(); });
  const pr = {}; box.querySelectorAll('[data-ip]').forEach(el => { const v = el.value.trim(); if (v !== '' && isFinite(+v)) pr[el.dataset.ip] = +v; }); if (Object.keys(pr).length) it.pr = pr; else delete it.pr;
  ['nw', 'lim', 'min', 'max', 'st', 'iv'].forEach(k => { if (it[k] === '' || it[k] == null) delete it[k]; else it[k] = +it[k]; });
  it.l = +it.l === 1 ? 1 : 2; ['ar', 'sp', 'spAr', 'u'].forEach(k => { if (!it[k]) delete it[k]; });
  return it;
}
function validItem(it) {
  if (!it.n) return t('Give the test a name');
  if (it.k === 'm' && (!isFinite(it.nw) || !isFinite(it.lim) || it.nw === it.lim)) return t('Enter the new value and the replace-at limit');
  if (it.k === 'r' && (!isFinite(it.min) || !isFinite(it.max) || it.min >= it.max)) return t('Enter a minimum and a higher maximum');
  if (it.k === 'i' && !(it.iv > 0)) return t('Enter the interval in km');
  return '';
}
export async function click(el, d) {
  if (!d.su) return false;
  const k = d.su, re = () => { C.render(); return true; };
  try {
    if (k === 'sub') { if (dirty && !confirm(t('Leave without saving?'))) return true; reset(); sub = d.k; return re(); }
    if (k === 'view') { view = d.k; return re(); }
    if (k === 'bredit') { editBr = d.id; return re(); }
    if (k === 'brcancel') { editBr = null; return re(); }
    if (k === 'brsave') {
      const v = {}; document.querySelectorAll('[data-bf]').forEach(i => v[i.dataset.bf] = i.value.trim());
      if (!v.name) return C.toast(t('Give the workshop a name')), true;
      el.disabled = true; const b = await data.saveBranch({ ...(d.id ? DB.branches[d.id] : {}), ...v, id: d.id || undefined });
      editBr = null; C.toast(d.id ? t('Saved') : t('Workshop added'));
      if (!d.id && confirm(t('Open {ws} now to set up its checklist and staff?', { ws: v.name }))) return switchTo(b.id);
      return re();
    }
    if (k === 'brdel') { const b = DB.branches[d.id]; if (!confirm(t('Delete {ws}? Its jobs and stock stay in the database but nobody can open them.', { ws: b.name }))) return true; await data.deleteBranch(d.id); editBr = null; if (data.branch() === d.id) return switchTo('main'); return re(); }
    if (k === 'bropen') return switchTo(d.id);
    // checklist
    if (k === 'allon' || k === 'alloff') { const on = k === 'allon'; work().forEach(s => { if (s.del) return; if (on) s.off = false; s.items.forEach(i => { if (!i.del && inV(i)) i.off = !on; }); }); dirty = true; return re(); }
    if (k === 'secall') { const s0 = findSec(d.id), on = d.v === '1'; if (on) s0.off = false; s0.items.forEach(i => { if (!i.del && inV(i)) i.off = !on; }); dirty = true; return re(); }
    if (k === 'sample') return sampleReport(d.l), true;
    if (k === 'open') { open[d.id] = !open[d.id]; return re(); }
    if (k === 'secup') { const w = work(), i = +d.i; [w[i - 1], w[i]] = [w[i], w[i - 1]]; dirty = true; return re(); }
    if (k === 'secren') { const s = findSec(d.id), n = prompt(t('Category name (English)'), s.n); if (n == null) return true; const a = prompt(t('Category name (Arabic, optional)'), s.ar || ''); s.n = n.trim() || s.n; s.ar = (a || '').trim() || undefined; dirty = true; return re(); }
    if (k === 'secadd') { const n = prompt(t('New category name (English)')); if (!n || !n.trim()) return true; const a = prompt(t('Category name (Arabic, optional)'), '') || ''; const id = 'c' + slug(n); work().push({ id, n: n.trim(), ar: a.trim() || undefined, custom: true, items: [] }); open[id] = true; dirty = true; return re(); }
    if (k === 'itup') { const s = findSec(d.sid), vis = s.items.map((x, j) => j).filter(j => !s.items[j].del && inV(s.items[j])), pos = vis.indexOf(+d.i); if (pos > 0) { const a = vis[pos - 1], b = vis[pos];[s.items[a], s.items[b]] = [s.items[b], s.items[a]]; dirty = true; } return re(); }
    if (k === 'itedit') { const s = findSec(d.sid), it = s.items.find(x => x.id === d.id); editIt = { sid: d.sid, id: d.id, it: clone(it) }; return re(); }
    if (k === 'itadd') { editIt = { sid: d.sid, id: null, it: { k: 'c', l: view === 'minor' ? 1 : 2, custom: true } }; return re(); }
    if (k === 'itcancel') { editIt = null; return re(); }
    if (k === 'itok') {
      const it = readItemForm(), err = validItem(it); if (err) return C.toast(err), true;
      const s = findSec(editIt.sid);
      if (editIt.id === null) { it.id = 'x' + slug(it.n); it.custom = true; s.items.push(it); }
      else { const j = s.items.findIndex(x => x.id === editIt.id); it.edited = true; s.items[j] = { ...s.items[j], ...it }; ['nw', 'lim', 'min', 'max', 'st', 'iv', 'ar', 'sp', 'spAr', 'u', 'pr'].forEach(f => { if (!(f in it)) delete s.items[j][f]; }); }
      editIt = null; dirty = true; return re();
    }
    if (k === 'itdel') { const s = findSec(d.sid), it = s.items.find(x => x.id === d.id); if (!confirm(t('Remove "{name}"? Older reports keep it.', { name: it.n }))) return true; it.del = true; it.off = true; dirty = true; return re(); }
    if (k === 'ckdefault') { if (!confirm(t('Go back to the standard Fahas Pro checklist? Your own tests are switched off, not lost from older reports.'))) return true; const keep = work().flatMap(s => s.items.filter(i => i.custom).map(i => ({ ...i, off: true, del: true, _s: s.id }))); W = defaultChecklist(); keep.forEach(i => { const s = W.find(x => x.id === i._s) || W[W.length - 1]; delete i._s; s.items.push(i); }); dirty = true; return re(); }
    if (k === 'cksave') { el.disabled = true; await data.saveSettings({ ck: clone(work()) }); dirty = false; W = null; C.toast(t('Checklist saved. Technicians see it on their next inspection.')); return re(); }
    // inventory categories
    if (k === 'icadd') { cats().push({ id: 'k' + slug('cat'), n: '', custom: true }); dirty = true; re(); const ins = document.querySelectorAll('[data-ic="n"]'); if (ins.length) ins[ins.length - 1].focus(); return true; }
    if (k === 'icdel') { const c = cats()[+d.i]; c.del = true; c.off = true; dirty = true; return re(); }
    if (k === 'icsave') { const cs = cats().filter(c => !(c.del && c.custom)).map(c => ({ ...c, n: (c.n || '').trim() || t('Other') })); el.disabled = true; await data.saveSettings({ invCats: cs }); dirty = false; Wcats = null; C.toast(t('Saved')); return re(); }
  } catch (e) { el.disabled = false; C.toast(e.message || t('Could not save')); return true; }
  return false;
}
export async function change(el) {
  const d = el.dataset;
  if (d.su === 'branch') { if (dirty && !confirm(t('Leave without saving?'))) { el.value = data.branch(); return true; } await switchTo(el.value); return true; }
  if (d.su === 'copyfrom') { const b = DB.branches[el.value]; if (!b) return true; if (!confirm(t('Replace this workshop\'s checklist with the one from {ws}? Nothing is saved until you tap Save checklist.', { ws: b.name }))) { el.value = ''; return true; } W = Array.isArray(b.ck) && b.ck.length ? clone(b.ck) : defaultChecklist(); dirty = true; C.render(); return true; }
  if (d.su === 'secon') { findSec(d.id).off = !el.checked; dirty = true; C.render(); return true; }
  if (d.su === 'iton') { const it = findSec(d.sid).items.find(x => x.id === d.id); it.off = !el.checked; dirty = true; C.render(); return true; }
  if (d.su === 'icon') { cats()[+d.i].off = !el.checked; dirty = true; C.render(); return true; }
  if (d.ie === 'k' && editIt) { const it = readItemForm(); editIt.it = it; C.render(); return true; }
  return false;
}
export function input(el) {
  if (el.dataset.ic) { const c = cats()[+el.dataset.i]; c[el.dataset.ic] = el.value; if (!dirty) { dirty = true; const b = document.querySelector('[data-su=icsave]'); if (b) b.disabled = false; const s = document.querySelector('.savebar span'); if (s) s.textContent = t('Unsaved changes'); } return true; }
  return false;
}
async function switchTo(id) {
  reset(); editBr = null; data.setBranch(id); C.toast(t('Opening {ws}…', { ws: (DB.branches[id] || {}).name || '' }));
  await data.start(); C.render(); return true;
}

// Sample report: a made-up inspection run through this workshop's checklist (including unsaved edits) and prices.
async function sampleReport(l) {
  if (!window.jspdf) return C.toast(t('PDF tools are still loading, try again in a moment'));
  const w = window.open('', '_blank'); if (w) w.document.write(`<p style="font:16px system-ui;padding:24px">${t('Building the PDF…')}</p>`);
  const saved = JSON.parse(JSON.stringify(SECTIONS));
  try {
    applyChecklist(JSON.parse(JSON.stringify(work())));
    const type = view, odo = 86420, items = {}; let n = 0;
    itemsFor(type).forEach(it => {
      n++; let v;
      if (it.k === 'm') v = +(it.nw - (it.nw - it.lim) * [0.25, 0.45, 0.15, 0.6, 0.88, 0.35, 0.95, 0.3][n % 8]).toFixed(1);
      else if (it.k === 'r') v = n % 7 === 0 ? +(it.min - (it.max - it.min) * 0.15).toFixed(2) : +((it.min + it.max) / 2).toFixed(2);
      else if (it.k === 'i') v = odo - Math.round(it.iv * [0.4, 0.7, 1.05, 0.2, 0.55][n % 5]);
      else if (it.k === 's') v = [20, 35, 55, 85, 10][n % 5];
      else v = ['p', 'p', 'p', 'a', 'p', 'f', 'p'][n % 7];
      items[it.id] = { v };
    });
    const id = 'sample' + Date.now(), x = { id, rev: 1, type, status: 'submitted', createdAt: Date.now() - 36e5, submittedAt: Date.now() - 18e5, vehicle: { plate: 'DXB A 48213', make: 'Toyota', model: 'Land Cruiser', year: '2021', vin: 'JTMHV05J804123456', odo: String(odo), fuel: 'Petrol' }, owner: { name: l === 'ar' ? 'أحمد المنصوري' : 'Ahmed Al Mansoori', cc: '+971', phone: '501234567', lang: l }, items, notes: t('Sample report: made-up readings to show the layout.', null, l), photoIds: [], techId: 'sample', ck: itemsFor(type).map(i => i.id) };
    const sm = summarize(x), est3 = {}, est = {}, dflt = [[320, 210, 120, 80], [180, 120, 0, 60], [450, 300, 180, 120], [95, 60, 35, 40]];
    sm.rep.forEach((r, i) => { const pr = r.it.pr || {}, d0 = dflt[i % dflt.length]; const o = { oem: pr.oem ?? d0[0], aft: pr.aft ?? d0[1], used: pr.used ?? d0[2], lab: pr.lab ?? d0[3] }; Object.keys(o).forEach(k => { if (!+o[k]) delete o[k]; }); est3[r.it.id] = o; est[r.it.id] = (o.oem || 0) + (o.lab || 0); });
    DB.appr[id] = { id, rev: 1, decision: 'approved', validUntil: Date.now() + (+DB.settings.validDays || 14) * 864e5, comment: t('Sample note to the owner: book a wheel alignment within two weeks.', null, l), est, est3, parts: [], by: C.me().id, at: Date.now() };
    const blob = await buildReport(x, uid => uid === 'sample' ? (l === 'ar' ? 'فني تجريبي' : 'Sample technician') : C.nm(uid), l);
    delete DB.appr[id];
    const url = URL.createObjectURL(blob); if (w) w.location.href = url; else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) { console.error(e); if (w) w.close(); C.toast(t('Could not build the PDF')); }
  finally { applyChecklist(saved); }
}
