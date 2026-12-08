// Inventory: stock (parts, fluids, consumables, tyres, batteries), suppliers, purchase orders, movements.
import * as data from './data.js?v=202612081556';
import { DB } from './data.js?v=202612081556';
import { esc, fmt, when, SECTIONS, clamp, itName, secName, stockUnit } from './checklist.js?v=202612081556';
import { t, lang } from './i18n.js?v=202612081556';

let C, tab = 'stock', q = '', cat = 'all', ep = null, es = null, epo = null, arm = null, po = null;
export const init = c => { C = c; };
export const reset = () => { ep = es = epo = arm = null; };
const avail = p => p.qty - p.reserved;
const isLow = p => avail(p) < p.min;
// Stock categories: defaults, or the workshop's own list (admin → Workshops → Inventory).
export const DEF_CATS = [{ id: 'part', n: 'Parts' }, { id: 'fluid', n: 'Fluids' }, { id: 'consumable', n: 'Consumables' }, { id: 'tyre', n: 'Tyres' }, { id: 'battery', n: 'Batteries' }];
export const catList = () => (Array.isArray(DB.settings.invCats) && DB.settings.invCats.length ? DB.settings.invCats : DEF_CATS).filter(c => !c.off);
const catAll = () => Array.isArray(DB.settings.invCats) && DB.settings.invCats.length ? DB.settings.invCats : DEF_CATS;
const cat_ = k => { const c = catAll().find(x => x.id === k); return !c ? (k || '') : (lang() === 'ar' && c.ar) ? c.ar : t(c.n); };
const UNITS = ['pc', 'set', 'pair', 'kit', 'L', 'ml', 'kg', 'm'];
const cur = () => esc(DB.settings.cur);
const n2 = v => fmt(v, Number.isInteger(+v) ? 0 : 2);
const supName = id => (DB.suppliers[id] || {}).name || t('No supplier');
const waNum = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.length === 10 && d.startsWith('05')) d = '971' + d.slice(1); return d; };
const poTotal = o => o.lines.reduce((t, l) => t + (+l.qty || 0) * (+l.cost || 0), 0);

export function html() {
  const mgr = C.isMgr(), parts = Object.values(DB.parts), low = parts.filter(isLow);
  const value = parts.reduce((t, p) => t + p.qty * p.cost, 0);
  const tabs = [['stock', 'Stock'], ['sup', 'Suppliers'], ['po', 'Purchase orders'], ['mv', 'Movements']].map(([k, l]) => [k, t(l)]);
  let body = '';
  if (tab === 'stock') body = ep ? partForm() : stockList(low, mgr);
  else if (tab === 'sup') body = es ? supForm() : supList(mgr);
  else if (tab === 'po') body = epo ? poForm() : poList(mgr);
  else body = moves();
  return `<div class="top"><div class="wrap"><h1>${C.icon('inv', 30)} ${t('Inventory')}</h1><p>${t('{a} items · {b} below minimum · stock value {v}', { a: parts.length, b: low.length, v: `${cur()} ${fmt(value, 0)}` })}${data.isDemo() ? ' · ' + t('sample data') : ''}</p></div></div>
  <div class="wrap"><div class="tabs">${tabs.map(([k, l]) => `<button data-iv="tab" data-k="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}<div style="height:30px"></div></div>`;
}
export function after() { requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll('.lv i[data-w]').forEach(i => i.style.width = i.dataset.w + '%'))); }

function stockList(low, mgr) {
  const term = q.trim().toLowerCase();
  const list = Object.values(DB.parts).filter(p => (cat === 'all' || (cat === 'low' ? isLow(p) : p.category === cat)) && (!term || (p.name + ' ' + p.sku + ' ' + p.location).toLowerCase().includes(term))).sort((a, b) => (isLow(b) - isLow(a)) || a.name.localeCompare(b.name));
  return `<div class="srch"><input type="search" data-iv-q placeholder="${t('Search name, SKU or shelf')}" value="${esc(q)}" aria-label="${t('Search stock')}">${mgr ? `<button class="btn pri" data-iv="newpart">${t('Add item')}</button>` : ''}</div>
  <div class="tabs">${[['all', t('All')], ['low', `${t('Low')} (${low.length})`], ...catList().map(c => [c.id, cat_(c.id)])].map(([k, l]) => `<button data-iv="cat" data-k="${k}" class="${cat === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  ${low.length && mgr ? `<div class="lowb"><div class="m"><b>${t('{n} items below minimum', { n: low.length })}</b><br><span style="font-size:13px">${esc(low.slice(0, 4).map(p => p.name).join(', '))}${low.length > 4 ? '…' : ''}</span></div><button class="btn" data-iv="autopo">${t('Draft orders')}</button></div>` : ''}
  ${list.length ? list.map((p, i) => { const a = avail(p), w = clamp(a / Math.max(p.min * 2, 1) * 100, 0, 100), col = isLow(p) ? 'var(--rep)' : a < p.min * 1.5 ? 'var(--mon)' : 'var(--ok)';
    return `<button class="row" data-iv="part" data-id="${esc(p.id)}" style="animation-delay:${Math.min(i, 10) * 30}ms"><span class="m"><b>${esc(p.name)}</b><small>${esc([p.sku, cat_(p.category), p.location].filter(Boolean).join(' · '))}${p.reserved ? ` · ${t('{n} reserved', { n: n2(p.reserved) })}` : ''} · ${cur()} ${fmt(p.price, 2)}</small></span><span class="lv"><i data-w="${w}" style="background:${col}"></i></span><span class="qty" style="color:${isLow(p) ? 'var(--rep)' : 'inherit'}">${n2(a)} ${esc(stockUnit(p.unit))}</span></button>`; }).join('') : `<div class="empty">${Object.keys(DB.parts).length ? t('Nothing matches.') : t('No stock items yet.') + (mgr ? ' ' + t('Add your first part, fluid or consumable.') : '')}</div>`}`;
}

function partForm() {
  const mgr = C.isMgr(), isNew = ep === 'new', p = isNew ? { name: '', sku: '', category: (catList()[0] || {}).id || 'part', unit: 'pc', min: 0, defQty: 1, cost: 0, price: 0, supplierId: '', links: [], location: '' } : DB.parts[ep];
  if (!p) { ep = null; return stockList([], mgr); }
  const dis = mgr ? '' : 'disabled';
  const F = (k, l, v, a = '') => `<label class="fld"><span>${t(l)}</span><input data-pf="${k}" value="${esc(v)}" ${a} ${dis}></label>`;
  const mv = DB.moves.filter(m => m.partId === p.id).slice(0, 8);
  return `<button class="mini" data-iv="back">${t('← Stock')}</button>
  <div class="box"><h3>${isNew ? t('New stock item') : esc(p.name)}</h3>
  ${!isNew ? `<div class="kv" style="margin-bottom:12px"><span>${t('On hand')}</span><b>${n2(p.qty)} ${esc(stockUnit(p.unit))}</b><span>${t('Reserved for jobs')}</span><b>${n2(p.reserved)} ${esc(stockUnit(p.unit))}</b><span>${t('Available')}</span><b style="color:${isLow(p) ? 'var(--rep)' : 'inherit'}">${n2(avail(p))} ${esc(stockUnit(p.unit))}${isLow(p) ? ' · ' + t('below minimum') : ''}</b></div>` : ''}
  ${F('name', 'Name *', p.name, 'required')}
  <div class="g3">${F('sku', 'SKU / part no.', p.sku)}<label class="fld"><span>${t('Category')}</span><select data-pf="category" ${dis}>${catList().map(c => c.id).map(k => `<option value="${k}" ${p.category === k ? 'selected' : ''}>${cat_(k)}</option>`).join('')}</select></label><label class="fld"><span>${t('Unit')}</span><select data-pf="unit" ${dis}>${UNITS.map(u => `<option value="${u}" ${p.unit === u ? 'selected' : ''}>${stockUnit(u)}</option>`).join('')}</select></label></div>
  <div class="g3">${F('min', 'Minimum stock', p.min, 'inputmode="decimal"')}${F('defQty', 'Qty used per job', p.defQty, 'inputmode="decimal"')}${isNew ? F('qty0', 'Opening stock', 0, 'inputmode="decimal"') : F('location', 'Shelf / location', p.location)}</div>
  <div class="g3">${F('cost', `${t('Cost')} (${cur()})`, p.cost, 'inputmode="decimal"')}${F('price', `${t('Selling price')} (${cur()})`, p.price, 'inputmode="decimal"')}<label class="fld"><span>${t('Supplier')}</span><select data-pf="supplierId" ${dis}><option value="">${t('None')}</option>${Object.values(DB.suppliers).map(s => `<option value="${esc(s.id)}" ${p.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div>
  ${isNew ? F('location', 'Shelf / location', p.location) : ''}
  <div class="fld"><span style="display:block;font-size:14px;color:var(--mut);margin-bottom:4px">${t('Used for these checks (offered to the manager when approving)')}</span><div class="links">${SECTIONS.map(s => `<b>${secName(s)}</b>${s.items.map(it => `<label><input type="checkbox" data-pl="${it.id}" ${p.links.includes(it.id) ? 'checked' : ''} ${dis}> ${esc(itName(it))}</label>`).join('')}`).join('')}</div></div>
  ${mgr ? `<div class="acts"><button class="btn pri" data-iv="savepart">${t('Save')}</button>${!isNew ? `<button class="btn danger" data-iv="delpart">${t(arm === p.id ? 'Tap again to delete' : 'Delete')}</button>` : ''}<button class="btn" data-iv="back">${t('Cancel')}</button></div>` : ''}</div>
  ${!isNew && mgr ? `<div class="box"><h3>${t('Adjust stock')}</h3><p class="note-s" style="margin-top:0">${t('For counts, damage or returns. Use a minus sign to remove.')}</p><div class="g3"><label class="fld"><span>${t('Change')} (${esc(stockUnit(p.unit))})</span><input id="adjq" inputmode="decimal" dir="ltr" placeholder="-2"></label><label class="fld" style="grid-column:span 2"><span>${t('Reason')}</span><input id="adjn" placeholder="${t('Stock count, damaged…')}"></label></div><button class="btn" data-iv="adjust">${t('Apply')}</button></div>` : ''}
  ${mv.length ? `<div class="box"><h3>${t('Recent movements')}</h3>${moveTable(mv)}</div>` : ''}`;
}

function supList(mgr) {
  const list = Object.values(DB.suppliers).sort((a, b) => a.name.localeCompare(b.name));
  return `${mgr ? `<div class="acts" style="margin-bottom:10px"><button class="btn pri" data-iv="newsup">${t('Add supplier')}</button></div>` : ''}
  ${list.length ? list.map(s => { const np = Object.values(DB.parts).filter(p => p.supplierId === s.id).length, open = Object.values(DB.pos).filter(o => o.supplierId === s.id && o.status !== 'received').length;
    return `<button class="row" data-iv="sup" data-id="${esc(s.id)}"><span class="m"><b>${esc(s.name)}</b><small>${esc([s.contact, s.phone, s.email].filter(Boolean).join(' · '))}</small><small>${t('{n} items supplied', { n: np })}${open ? ` · ${t('{n} open orders', { n: open })}` : ''}</small></span></button>`; }).join('') : `<div class="empty">${t('No suppliers yet.')}</div>`}`;
}
function supForm() {
  const mgr = C.isMgr(), isNew = es === 'new', s = isNew ? { name: '', contact: '', phone: '', email: '' } : DB.suppliers[es];
  if (!s) { es = null; return supList(mgr); }
  const dis = mgr ? '' : 'disabled', F = (k, l, a = '') => `<label class="fld"><span>${t(l)}</span><input data-sf="${k}" value="${esc(s[k])}" ${a} ${dis}></label>`;
  return `<button class="mini" data-iv="back">${t('← Suppliers')}</button><div class="box"><h3>${isNew ? t('New supplier') : esc(s.name)}</h3>${F('name', 'Company name *')}<div class="g3">${F('contact', 'Contact person')}${F('phone', 'Phone / WhatsApp', 'inputmode="tel"')}${F('email', 'Email', 'inputmode="email"')}</div>
  ${mgr ? `<div class="acts"><button class="btn pri" data-iv="savesup">${t('Save')}</button>${!isNew ? `<button class="btn danger" data-iv="delsup">${t(arm === s.id ? 'Tap again to delete' : 'Delete')}</button>` : ''}<button class="btn" data-iv="back">${t('Cancel')}</button></div>` : ''}</div>`;
}

function poList(mgr) {
  const list = Object.values(DB.pos).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return `${mgr ? `<div class="acts" style="margin-bottom:10px"><button class="btn pri" data-iv="newpo">${t('New order')}</button><button class="btn" data-iv="autopo">${t('Draft orders for low stock')}</button></div>` : ''}
  ${list.length ? list.map(o => `<button class="row" data-iv="po" data-id="${esc(o.id)}"><span class="m"><b>${esc(o.ref)}</b><small>${esc(supName(o.supplierId))} · ${t('{n} lines', { n: o.lines.length })} · ${when(o.createdAt)}</small></span><span class="qty">${cur()} ${fmt(poTotal(o), 2)}</span><span class="pill p-${o.status === 'draft' ? 'draft' : o.status}">${t(o.status[0].toUpperCase() + o.status.slice(1))}</span></button>`).join('') : `<div class="empty">${t('No purchase orders yet.')}</div>`}`;
}
const newRef = () => { const d = new Date(); return `PO-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; };
function poForm() {
  const mgr = C.isMgr(), edit = mgr && po.status === 'draft', dis = edit ? '' : 'disabled';
  const parts = Object.values(DB.parts).sort((a, b) => (b.supplierId === po.supplierId) - (a.supplierId === po.supplierId) || a.name.localeCompare(b.name));
  const sup = DB.suppliers[po.supplierId], wa = sup && waNum(sup.phone);
  const msg = `${t('Purchase order')} ${po.ref} · ${DB.settings.workshop}\n` + po.lines.map(l => { const p = DB.parts[l.part_id]; return `- ${p ? p.name : t('Item')}${p && p.sku ? ` (${p.sku})` : ''}: ${l.qty} ${p ? stockUnit(p.unit) : ''}`; }).join('\n') + '\n' + t('Please confirm price and delivery. Thank you.');
  return `<button class="mini" data-iv="back">${t('← Orders')}</button><div class="box"><h3>${esc(po.ref)} <span class="pill p-${po.status === 'draft' ? 'draft' : po.status}">${t(po.status[0].toUpperCase() + po.status.slice(1))}</span></h3>
  <label class="fld"><span>${t('Supplier')}</span><select data-po="supplier" ${dis}><option value="">${t('Choose…')}</option>${Object.values(DB.suppliers).map(s => `<option value="${esc(s.id)}" ${po.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <div class="pol note-s"><span>${t('Item')}</span><span>${t('Qty')}</span><span class="c">${t('Unit cost')}</span><span></span></div>
  ${po.lines.map((l, i) => `<div class="pol"><select data-pol="part" data-i="${i}" ${dis}><option value="">${t('Choose item…')}</option>${parts.map(p => `<option value="${esc(p.id)}" ${l.part_id === p.id ? 'selected' : ''}>${esc(p.name)} (${n2(avail(p))} ${esc(stockUnit(p.unit))})</option>`).join('')}</select><input data-pol="qty" data-i="${i}" inputmode="decimal" value="${esc(l.qty)}" ${dis}><input class="c" data-pol="cost" data-i="${i}" inputmode="decimal" value="${esc(l.cost)}" ${dis}>${edit ? `<button class="mini" data-iv="rmline" data-i="${i}" aria-label="${t('Remove line')}">✕</button>` : '<span></span>'}</div>`).join('')}
  ${edit ? `<button class="mini" data-iv="addline">${t('Add line')}</button>` : ''}
  <p style="text-align:end;margin:10px 0">${t('Total')} <b id="pot">${cur()} ${fmt(poTotal(po), 2)}</b></p>
  ${mgr ? `<div class="acts">${po.status === 'draft' ? `<button class="btn" data-iv="savepo">${t('Save draft')}</button><button class="btn pri" data-iv="orderpo">${t('Mark as ordered')}</button>` : ''}${po.status === 'ordered' ? `<button class="btn okb" data-iv="recvpo">${t('Receive into stock')}</button>` : ''}${wa && po.status !== 'received' ? `<a class="btn" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${t('WhatsApp supplier')}</a>` : ''}${po.status !== 'received' && DB.pos[po.id] ? `<button class="btn danger" data-iv="delpo">${t(arm === po.id ? 'Tap again to delete' : 'Delete')}</button>` : ''}</div>` : ''}
  ${po.status === 'received' ? `<p class="note-s">${t('Received {d}. Stock and costs were updated.', { d: when(po.receivedAt) })}</p>` : ''}</div>`;
}

function moveTable(list) {
  const K = { in: [t('Received'), 'var(--ok)'], out: [t('Used on job'), 'var(--rep)'], reserve: [t('Reserved'), 'var(--mon)'], release: [t('Released'), 'var(--mut)'], adjust: [t('Adjusted'), 'var(--acc)'] };
  return `<table class="t stack"><thead><tr><th>${t('When')}</th><th>${t('Item')}</th><th>${t('Type')}</th><th class="r">${t('Qty')}</th><th>${t('Reference')}</th></tr></thead><tbody>${list.map(m => { const p = DB.parts[m.partId], k = K[m.kind] || [m.kind, 'var(--mut)']; const ref = C.jobRef(m.ref); return `<tr><td>${when(m.at)}</td><td>${esc(p ? p.name : t('Deleted item'))}</td><td><b style="color:${k[1]}">${k[0]}</b></td><td class="r">${m.kind === 'out' ? '−' : m.qty > 0 && m.kind !== 'reserve' ? '+' : ''}${n2(Math.abs(m.qty))} ${esc(p ? stockUnit(p.unit) : '')}</td><td>${esc(ref)}</td></tr>`; }).join('')}</tbody></table>`;
}
function moves() { return DB.moves.length ? `<div class="box scroll">${moveTable(DB.moves.slice(0, 150))}</div>` : `<div class="empty">${t('No stock movements yet. Receiving orders, approving jobs and adjustments show up here.')}</div>`; }

/* ---------- events ---------- */
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
export async function click(t, d) {
  const a = d.iv; if (!a) return false;
  const done = () => { C.render(); window.scrollTo(0, 0); };
  try {
    switch (a) {
      case 'tab': tab = d.k; reset(); return done(), true;
      case 'cat': cat = d.k; C.render(); return true;
      case 'back': reset(); return done(), true;
      case 'part': ep = d.id; arm = null; return done(), true;
      case 'newpart': ep = 'new'; return done(), true;
      case 'sup': es = d.id; arm = null; return done(), true;
      case 'newsup': es = 'new'; return done(), true;
      case 'po': po = structuredClone(DB.pos[d.id]); epo = d.id; arm = null; return done(), true;
      case 'newpo': po = { id: null, ref: newRef(), supplierId: '', status: 'draft', lines: [{ part_id: '', qty: 1, cost: 0 }] }; epo = 'new'; tab = 'po'; return done(), true;
      case 'savepart': {
        const v = {}; document.querySelectorAll('[data-pf]').forEach(i => v[i.dataset.pf] = i.value.trim());
        if (!v.name) { C.toast(t('Give the item a name')); return true; }
        const links = [...document.querySelectorAll('[data-pl]:checked')].map(i => i.dataset.pl);
        const p = { ...(ep === 'new' ? {} : DB.parts[ep]), name: v.name, sku: v.sku, category: v.category, unit: v.unit, min: num(v.min), defQty: num(v.defQty) || 1, cost: num(v.cost), price: num(v.price), supplierId: v.supplierId || null, location: v.location, links };
        await data.savePart(p, ep === 'new' ? num(v.qty0) : null); C.toast(t('Saved')); reset(); return done(), true;
      }
      case 'delpart': if (arm !== ep) { arm = ep; C.render(); return true; } await data.deletePart(ep); C.toast(t('Deleted')); reset(); return done(), true;
      case 'adjust': { const dq = num(document.getElementById('adjq').value), note = document.getElementById('adjn').value.trim(); if (!dq) { C.toast(t('Enter a change, e.g. 5 or -2')); return true; } await data.adjustStock(ep, dq, note || t('Adjustment')); C.toast(t('Stock updated')); C.render(); return true; }
      case 'savesup': { const v = {}; document.querySelectorAll('[data-sf]').forEach(i => v[i.dataset.sf] = i.value.trim()); if (!v.name) { C.toast(t('Enter the company name')); return true; } await data.saveSupplier({ ...(es === 'new' ? {} : DB.suppliers[es]), ...v }); C.toast(t('Saved')); reset(); return done(), true; }
      case 'delsup': if (arm !== es) { arm = es; C.render(); return true; } await data.deleteSupplier(es); reset(); return done(), true;
      case 'addline': po.lines.push({ part_id: '', qty: 1, cost: 0 }); C.render(); return true;
      case 'rmline': po.lines.splice(+d.i, 1); C.render(); return true;
      case 'savepo': case 'orderpo': {
        po.lines = po.lines.filter(l => l.part_id && num(l.qty) > 0).map(l => ({ part_id: l.part_id, qty: num(l.qty), cost: num(l.cost) }));
        if (!po.lines.length) { C.toast(t('Add at least one item')); return true; }
        if (a === 'orderpo') { if (!po.supplierId) { C.toast(t('Choose a supplier first')); return true; } po.status = 'ordered'; }
        await data.savePO(po); C.toast(t(a === 'orderpo' ? 'Marked as ordered' : 'Draft saved')); reset(); return done(), true;
      }
      case 'recvpo': await data.receivePO(po.id); C.toast(t('Received: stock updated')); reset(); return done(), true;
      case 'delpo': if (arm !== po.id) { arm = po.id; C.render(); return true; } await data.deletePO(po.id); reset(); return done(), true;
      case 'autopo': {
        const low = Object.values(DB.parts).filter(isLow); if (!low.length) { C.toast(t('Nothing is below minimum')); return true; }
        const groups = {}; low.forEach(p => { (groups[p.supplierId || ''] = groups[p.supplierId || ''] || []).push(p); });
        const openFor = pid => Object.values(DB.pos).some(o => o.status !== 'received' && o.lines.some(l => l.part_id === pid));
        let n = 0;
        for (const [sid, ps] of Object.entries(groups)) {
          const lines = ps.filter(p => !openFor(p.id)).map(p => ({ part_id: p.id, qty: Math.max(Math.ceil(p.min * 2 - avail(p)), Math.ceil(p.defQty)), cost: p.cost }));
          if (lines.length) { await data.savePO({ ref: newRef(), supplierId: sid || null, status: 'draft', lines }); n++; }
        }
        C.toast(n ? t('{n} draft orders created', { n }) : t('Low items already have open orders')); tab = 'po'; reset(); return done(), true;
      }
    }
  } catch (e) { C.toast(e && e.message ? e.message : t('Could not save')); return true; }
  return false;
}
export function input(t) {
  if (t.matches('[data-iv-q]')) { q = t.value; const pos = t.selectionStart; C.render(); const n = document.querySelector('[data-iv-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } return true; }
  if (t.dataset.pol != null && po) { const l = po.lines[+t.dataset.i]; if (t.dataset.pol === 'part') { l.part_id = t.value; const p = DB.parts[t.value]; if (p) { l.cost = p.cost; if (!po.supplierId && p.supplierId) po.supplierId = p.supplierId; } C.render(); } else { l[t.dataset.pol] = t.value; const el = document.getElementById('pot'); if (el) el.textContent = `${DB.settings.cur} ${fmt(poTotal(po), 2)}`; } return true; }
  if (t.dataset.po === 'supplier' && po) { po.supplierId = t.value; C.render(); return true; }
  return false;
}
