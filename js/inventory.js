// Inventory: stock (parts, fluids, consumables, tyres, batteries), suppliers, purchase orders, movements.
import * as data from './data.js';
import { DB } from './data.js';
import { esc, fmt, when, SECTIONS, clamp } from './checklist.js';

let C, tab = 'stock', q = '', cat = 'all', ep = null, es = null, epo = null, arm = null, po = null;
export const init = c => { C = c; };
export const reset = () => { ep = es = epo = arm = null; };
const avail = p => p.qty - p.reserved;
const isLow = p => avail(p) < p.min;
const CATS = { part: 'Parts', fluid: 'Fluids', consumable: 'Consumables', tyre: 'Tyres', battery: 'Batteries' };
const UNITS = ['pc', 'set', 'pair', 'kit', 'L', 'ml', 'kg', 'm'];
const cur = () => esc(DB.settings.cur);
const n2 = v => fmt(v, Number.isInteger(+v) ? 0 : 2);
const supName = id => (DB.suppliers[id] || {}).name || 'No supplier';
const waNum = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.length === 10 && d.startsWith('05')) d = '971' + d.slice(1); return d; };
const poTotal = o => o.lines.reduce((t, l) => t + (+l.qty || 0) * (+l.cost || 0), 0);

export function html() {
  const mgr = C.isMgr(), parts = Object.values(DB.parts), low = parts.filter(isLow);
  const value = parts.reduce((t, p) => t + p.qty * p.cost, 0);
  const tabs = [['stock', 'Stock'], ['sup', 'Suppliers'], ['po', 'Purchase orders'], ['mv', 'Movements']];
  let body = '';
  if (tab === 'stock') body = ep ? partForm() : stockList(low, mgr);
  else if (tab === 'sup') body = es ? supForm() : supList(mgr);
  else if (tab === 'po') body = epo ? poForm() : poList(mgr);
  else body = moves();
  return `<div class="top"><div class="wrap"><h1>Inventory</h1><p>${parts.length} items · ${low.length} below minimum · stock value ${cur()} ${fmt(value, 0)}${data.isDemo() ? ' · sample data' : ''}</p></div></div>
  <div class="wrap"><div class="tabs">${tabs.map(([k, l]) => `<button data-iv="tab" data-k="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}<div style="height:30px"></div></div>`;
}
export function after() { requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll('.lv i[data-w]').forEach(i => i.style.width = i.dataset.w + '%'))); }

function stockList(low, mgr) {
  const term = q.trim().toLowerCase();
  const list = Object.values(DB.parts).filter(p => (cat === 'all' || (cat === 'low' ? isLow(p) : p.category === cat)) && (!term || (p.name + ' ' + p.sku + ' ' + p.location).toLowerCase().includes(term))).sort((a, b) => (isLow(b) - isLow(a)) || a.name.localeCompare(b.name));
  return `<div class="srch"><input type="search" data-iv-q placeholder="Search name, SKU or shelf" value="${esc(q)}" aria-label="Search stock">${mgr ? '<button class="btn pri" data-iv="newpart">Add item</button>' : ''}</div>
  <div class="tabs">${[['all', 'All'], ['low', `Low (${low.length})`], ...Object.entries(CATS)].map(([k, l]) => `<button data-iv="cat" data-k="${k}" class="${cat === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  ${low.length && mgr ? `<div class="lowb"><div class="m"><b>${low.length} items below minimum</b><br><span style="font-size:13px">${esc(low.slice(0, 4).map(p => p.name).join(', '))}${low.length > 4 ? '…' : ''}</span></div><button class="btn" data-iv="autopo">Draft orders</button></div>` : ''}
  ${list.length ? list.map((p, i) => { const a = avail(p), w = clamp(a / Math.max(p.min * 2, 1) * 100, 0, 100), col = isLow(p) ? 'var(--rep)' : a < p.min * 1.5 ? 'var(--mon)' : 'var(--ok)';
    return `<button class="row" data-iv="part" data-id="${esc(p.id)}" style="animation-delay:${Math.min(i, 10) * 30}ms"><span class="m"><b>${esc(p.name)}</b><small>${esc([p.sku, CATS[p.category], p.location].filter(Boolean).join(' · '))}${p.reserved ? ` · ${n2(p.reserved)} reserved` : ''} · ${cur()} ${fmt(p.price, 2)}</small></span><span class="lv"><i data-w="${w}" style="background:${col}"></i></span><span class="qty" style="color:${isLow(p) ? 'var(--rep)' : 'inherit'}">${n2(a)} ${esc(p.unit)}</span></button>`; }).join('') : `<div class="empty">${Object.keys(DB.parts).length ? 'Nothing matches.' : 'No stock items yet.' + (mgr ? ' Add your first part, fluid or consumable.' : '')}</div>`}`;
}

function partForm() {
  const mgr = C.isMgr(), isNew = ep === 'new', p = isNew ? { name: '', sku: '', category: 'part', unit: 'pc', min: 0, defQty: 1, cost: 0, price: 0, supplierId: '', links: [], location: '' } : DB.parts[ep];
  if (!p) { ep = null; return stockList([], mgr); }
  const dis = mgr ? '' : 'disabled';
  const F = (k, l, v, a = '') => `<label class="fld"><span>${l}</span><input data-pf="${k}" value="${esc(v)}" ${a} ${dis}></label>`;
  const mv = DB.moves.filter(m => m.partId === p.id).slice(0, 8);
  return `<button class="mini" data-iv="back">← Stock</button>
  <div class="box"><h3>${isNew ? 'New stock item' : esc(p.name)}</h3>
  ${!isNew ? `<div class="kv" style="margin-bottom:12px"><span>On hand</span><b>${n2(p.qty)} ${esc(p.unit)}</b><span>Reserved for jobs</span><b>${n2(p.reserved)} ${esc(p.unit)}</b><span>Available</span><b style="color:${isLow(p) ? 'var(--rep)' : 'inherit'}">${n2(avail(p))} ${esc(p.unit)}${isLow(p) ? ' · below minimum' : ''}</b></div>` : ''}
  ${F('name', 'Name *', p.name, 'required')}
  <div class="g3">${F('sku', 'SKU / part no.', p.sku)}<label class="fld"><span>Category</span><select data-pf="category" ${dis}>${Object.entries(CATS).map(([k, l]) => `<option value="${k}" ${p.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="fld"><span>Unit</span><select data-pf="unit" ${dis}>${UNITS.map(u => `<option ${p.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label></div>
  <div class="g3">${F('min', 'Minimum stock', p.min, 'inputmode="decimal"')}${F('defQty', 'Qty used per job', p.defQty, 'inputmode="decimal"')}${isNew ? F('qty0', 'Opening stock', 0, 'inputmode="decimal"') : F('location', 'Shelf / location', p.location)}</div>
  <div class="g3">${F('cost', `Cost (${cur()})`, p.cost, 'inputmode="decimal"')}${F('price', `Selling price (${cur()})`, p.price, 'inputmode="decimal"')}<label class="fld"><span>Supplier</span><select data-pf="supplierId" ${dis}><option value="">None</option>${Object.values(DB.suppliers).map(s => `<option value="${esc(s.id)}" ${p.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div>
  ${isNew ? F('location', 'Shelf / location', p.location) : ''}
  <div class="fld"><span style="display:block;font-size:14px;color:var(--mut);margin-bottom:4px">Used for these checks (offered to the manager when approving)</span><div class="links">${SECTIONS.map(s => `<b>${s.n}</b>${s.items.map(it => `<label><input type="checkbox" data-pl="${it.id}" ${p.links.includes(it.id) ? 'checked' : ''} ${dis}> ${esc(it.n)}</label>`).join('')}`).join('')}</div></div>
  ${mgr ? `<div class="acts"><button class="btn pri" data-iv="savepart">Save</button>${!isNew ? `<button class="btn danger" data-iv="delpart">${arm === p.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}<button class="btn" data-iv="back">Cancel</button></div>` : ''}</div>
  ${!isNew && mgr ? `<div class="box"><h3>Adjust stock</h3><p class="note-s" style="margin-top:0">For counts, damage or returns. Use a minus sign to remove.</p><div class="g3"><label class="fld"><span>Change (${esc(p.unit)})</span><input id="adjq" inputmode="decimal" placeholder="e.g. -2"></label><label class="fld" style="grid-column:span 2"><span>Reason</span><input id="adjn" placeholder="Stock count, damaged…"></label></div><button class="btn" data-iv="adjust">Apply</button></div>` : ''}
  ${mv.length ? `<div class="box"><h3>Recent movements</h3>${moveTable(mv)}</div>` : ''}`;
}

function supList(mgr) {
  const list = Object.values(DB.suppliers).sort((a, b) => a.name.localeCompare(b.name));
  return `${mgr ? '<div class="acts" style="margin-bottom:10px"><button class="btn pri" data-iv="newsup">Add supplier</button></div>' : ''}
  ${list.length ? list.map(s => { const np = Object.values(DB.parts).filter(p => p.supplierId === s.id).length, open = Object.values(DB.pos).filter(o => o.supplierId === s.id && o.status !== 'received').length;
    return `<button class="row" data-iv="sup" data-id="${esc(s.id)}"><span class="m"><b>${esc(s.name)}</b><small>${esc([s.contact, s.phone, s.email].filter(Boolean).join(' · '))}</small><small>${np} items supplied${open ? ` · ${open} open orders` : ''}</small></span></button>`; }).join('') : '<div class="empty">No suppliers yet.</div>'}`;
}
function supForm() {
  const mgr = C.isMgr(), isNew = es === 'new', s = isNew ? { name: '', contact: '', phone: '', email: '' } : DB.suppliers[es];
  if (!s) { es = null; return supList(mgr); }
  const dis = mgr ? '' : 'disabled', F = (k, l, a = '') => `<label class="fld"><span>${l}</span><input data-sf="${k}" value="${esc(s[k])}" ${a} ${dis}></label>`;
  return `<button class="mini" data-iv="back">← Suppliers</button><div class="box"><h3>${isNew ? 'New supplier' : esc(s.name)}</h3>${F('name', 'Company name *')}<div class="g3">${F('contact', 'Contact person')}${F('phone', 'Phone / WhatsApp', 'inputmode="tel"')}${F('email', 'Email', 'inputmode="email"')}</div>
  ${mgr ? `<div class="acts"><button class="btn pri" data-iv="savesup">Save</button>${!isNew ? `<button class="btn danger" data-iv="delsup">${arm === s.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}<button class="btn" data-iv="back">Cancel</button></div>` : ''}</div>`;
}

function poList(mgr) {
  const list = Object.values(DB.pos).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return `${mgr ? '<div class="acts" style="margin-bottom:10px"><button class="btn pri" data-iv="newpo">New order</button><button class="btn" data-iv="autopo">Draft orders for low stock</button></div>' : ''}
  ${list.length ? list.map(o => `<button class="row" data-iv="po" data-id="${esc(o.id)}"><span class="m"><b>${esc(o.ref)}</b><small>${esc(supName(o.supplierId))} · ${o.lines.length} lines · ${when(o.createdAt)}</small></span><span class="qty">${cur()} ${fmt(poTotal(o), 2)}</span><span class="pill p-${o.status === 'draft' ? 'draft' : o.status}">${o.status[0].toUpperCase() + o.status.slice(1)}</span></button>`).join('') : '<div class="empty">No purchase orders yet.</div>'}`;
}
const newRef = () => { const d = new Date(); return `PO-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; };
function poForm() {
  const mgr = C.isMgr(), edit = mgr && po.status === 'draft', dis = edit ? '' : 'disabled';
  const parts = Object.values(DB.parts).sort((a, b) => (b.supplierId === po.supplierId) - (a.supplierId === po.supplierId) || a.name.localeCompare(b.name));
  const sup = DB.suppliers[po.supplierId], wa = sup && waNum(sup.phone);
  const msg = `Purchase order ${po.ref} from ${DB.settings.workshop}\n` + po.lines.map(l => { const p = DB.parts[l.part_id]; return `- ${p ? p.name : 'Item'}${p && p.sku ? ` (${p.sku})` : ''}: ${l.qty} ${p ? p.unit : ''}`; }).join('\n') + '\nPlease confirm price and delivery. Thank you.';
  return `<button class="mini" data-iv="back">← Orders</button><div class="box"><h3>${esc(po.ref)} <span class="pill p-${po.status === 'draft' ? 'draft' : po.status}">${po.status}</span></h3>
  <label class="fld"><span>Supplier</span><select data-po="supplier" ${dis}><option value="">Choose…</option>${Object.values(DB.suppliers).map(s => `<option value="${esc(s.id)}" ${po.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <div class="pol note-s"><span>Item</span><span>Qty</span><span class="c">Unit cost</span><span></span></div>
  ${po.lines.map((l, i) => `<div class="pol"><select data-pol="part" data-i="${i}" ${dis}><option value="">Choose item…</option>${parts.map(p => `<option value="${esc(p.id)}" ${l.part_id === p.id ? 'selected' : ''}>${esc(p.name)} (${n2(avail(p))} ${esc(p.unit)})</option>`).join('')}</select><input data-pol="qty" data-i="${i}" inputmode="decimal" value="${esc(l.qty)}" ${dis}><input class="c" data-pol="cost" data-i="${i}" inputmode="decimal" value="${esc(l.cost)}" ${dis}>${edit ? `<button class="mini" data-iv="rmline" data-i="${i}" aria-label="Remove line">✕</button>` : '<span></span>'}</div>`).join('')}
  ${edit ? '<button class="mini" data-iv="addline">Add line</button>' : ''}
  <p style="text-align:right;margin:10px 0">Total <b id="pot">${cur()} ${fmt(poTotal(po), 2)}</b></p>
  ${mgr ? `<div class="acts">${po.status === 'draft' ? `<button class="btn" data-iv="savepo">Save draft</button><button class="btn pri" data-iv="orderpo">Mark as ordered</button>` : ''}${po.status === 'ordered' ? '<button class="btn okb" data-iv="recvpo">Receive into stock</button>' : ''}${wa && po.status !== 'received' ? `<a class="btn" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp supplier</a>` : ''}${po.status !== 'received' && DB.pos[po.id] ? `<button class="btn danger" data-iv="delpo">${arm === po.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div>` : ''}
  ${po.status === 'received' ? `<p class="note-s">Received ${when(po.receivedAt)}. Stock and costs were updated.</p>` : ''}</div>`;
}

function moveTable(list) {
  const K = { in: ['Received', 'var(--ok)'], out: ['Used on job', 'var(--rep)'], reserve: ['Reserved', 'var(--mon)'], release: ['Released', 'var(--mut)'], adjust: ['Adjusted', 'var(--acc)'] };
  return `<table class="t stack"><thead><tr><th>When</th><th>Item</th><th>Type</th><th class="r">Qty</th><th>Reference</th></tr></thead><tbody>${list.map(m => { const p = DB.parts[m.partId], k = K[m.kind] || [m.kind, 'var(--mut)']; const ref = C.jobRef(m.ref); return `<tr><td>${when(m.at)}</td><td>${esc(p ? p.name : 'Deleted item')}</td><td><b style="color:${k[1]}">${k[0]}</b></td><td class="r">${m.kind === 'out' ? '−' : m.qty > 0 && m.kind !== 'reserve' ? '+' : ''}${n2(Math.abs(m.qty))} ${esc(p ? p.unit : '')}</td><td>${esc(ref)}</td></tr>`; }).join('')}</tbody></table>`;
}
function moves() { return DB.moves.length ? `<div class="box scroll">${moveTable(DB.moves.slice(0, 150))}</div>` : '<div class="empty">No stock movements yet. Receiving orders, approving jobs and adjustments show up here.</div>'; }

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
        if (!v.name) { C.toast('Give the item a name'); return true; }
        const links = [...document.querySelectorAll('[data-pl]:checked')].map(i => i.dataset.pl);
        const p = { ...(ep === 'new' ? {} : DB.parts[ep]), name: v.name, sku: v.sku, category: v.category, unit: v.unit, min: num(v.min), defQty: num(v.defQty) || 1, cost: num(v.cost), price: num(v.price), supplierId: v.supplierId || null, location: v.location, links };
        await data.savePart(p, ep === 'new' ? num(v.qty0) : null); C.toast('Saved'); reset(); return done(), true;
      }
      case 'delpart': if (arm !== ep) { arm = ep; C.render(); return true; } await data.deletePart(ep); C.toast('Deleted'); reset(); return done(), true;
      case 'adjust': { const dq = num(document.getElementById('adjq').value), note = document.getElementById('adjn').value.trim(); if (!dq) { C.toast('Enter a change, e.g. 5 or -2'); return true; } await data.adjustStock(ep, dq, note || 'Adjustment'); C.toast('Stock updated'); C.render(); return true; }
      case 'savesup': { const v = {}; document.querySelectorAll('[data-sf]').forEach(i => v[i.dataset.sf] = i.value.trim()); if (!v.name) { C.toast('Enter the company name'); return true; } await data.saveSupplier({ ...(es === 'new' ? {} : DB.suppliers[es]), ...v }); C.toast('Saved'); reset(); return done(), true; }
      case 'delsup': if (arm !== es) { arm = es; C.render(); return true; } await data.deleteSupplier(es); reset(); return done(), true;
      case 'addline': po.lines.push({ part_id: '', qty: 1, cost: 0 }); C.render(); return true;
      case 'rmline': po.lines.splice(+d.i, 1); C.render(); return true;
      case 'savepo': case 'orderpo': {
        po.lines = po.lines.filter(l => l.part_id && num(l.qty) > 0).map(l => ({ part_id: l.part_id, qty: num(l.qty), cost: num(l.cost) }));
        if (!po.lines.length) { C.toast('Add at least one item'); return true; }
        if (a === 'orderpo') { if (!po.supplierId) { C.toast('Choose a supplier first'); return true; } po.status = 'ordered'; }
        await data.savePO(po); C.toast(a === 'orderpo' ? 'Marked as ordered' : 'Draft saved'); reset(); return done(), true;
      }
      case 'recvpo': await data.receivePO(po.id); C.toast('Received: stock updated'); reset(); return done(), true;
      case 'delpo': if (arm !== po.id) { arm = po.id; C.render(); return true; } await data.deletePO(po.id); reset(); return done(), true;
      case 'autopo': {
        const low = Object.values(DB.parts).filter(isLow); if (!low.length) { C.toast('Nothing is below minimum'); return true; }
        const groups = {}; low.forEach(p => { (groups[p.supplierId || ''] = groups[p.supplierId || ''] || []).push(p); });
        const openFor = pid => Object.values(DB.pos).some(o => o.status !== 'received' && o.lines.some(l => l.part_id === pid));
        let n = 0;
        for (const [sid, ps] of Object.entries(groups)) {
          const lines = ps.filter(p => !openFor(p.id)).map(p => ({ part_id: p.id, qty: Math.max(Math.ceil(p.min * 2 - avail(p)), Math.ceil(p.defQty)), cost: p.cost }));
          if (lines.length) { await data.savePO({ ref: newRef(), supplierId: sid || null, status: 'draft', lines }); n++; }
        }
        C.toast(n ? `${n} draft order${n > 1 ? 's' : ''} created` : 'Low items already have open orders'); tab = 'po'; reset(); return done(), true;
      }
    }
  } catch (e) { C.toast(e && e.message ? e.message : 'Could not save'); return true; }
  return false;
}
export function input(t) {
  if (t.matches('[data-iv-q]')) { q = t.value; const pos = t.selectionStart; C.render(); const n = document.querySelector('[data-iv-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } return true; }
  if (t.dataset.pol != null && po) { const l = po.lines[+t.dataset.i]; if (t.dataset.pol === 'part') { l.part_id = t.value; const p = DB.parts[t.value]; if (p) { l.cost = p.cost; if (!po.supplierId && p.supplierId) po.supplierId = p.supplierId; } C.render(); } else { l[t.dataset.pol] = t.value; const el = document.getElementById('pot'); if (el) el.textContent = `${DB.settings.cur} ${fmt(poTotal(po), 2)}`; } return true; }
  if (t.dataset.po === 'supplier' && po) { po.supplierId = t.value; C.render(); return true; }
  return false;
}
