// Data layer: Supabase when configured, otherwise a demo store in this browser.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { newId } from './checklist.js';
import { lang } from './i18n.js';

export const DB = { insp: {}, appr: {}, profiles: {}, parts: {}, suppliers: {}, pos: {}, moves: [], settings: { workshop: 'Fahas Pro Workshop', phone: '', cur: 'AED' } };
export const PH = {};
let sb = null, me = null;
const subs = [];
export const onChange = f => subs.push(f);
const emit = () => subs.forEach(f => f());
export const isDemo = () => !sb;
export const getMe = () => me;

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } },
};
export const local = LS;
const ts = v => v ? Date.parse(v) : null;
const iso = v => v ? new Date(v).toISOString() : null;
const num = v => v == null ? 0 : +v;

/* ---------- row mapping ---------- */
const M = {
  inspections: [r => ({ id: r.id, rev: r.rev, type: r.type, status: r.status, progress: r.progress || 0, step: r.step_name, vehicle: r.vehicle || {}, owner: r.owner || {}, items: r.items || {}, notes: r.notes || '', photoIds: r.photo_ids || [], techId: r.tech_id, createdAt: ts(r.created_at), submittedAt: ts(r.submitted_at), updatedAt: ts(r.updated_at) }), 'insp', 'id'],
  approvals: [r => ({ id: r.inspection_id, rev: r.rev, decision: r.decision, comment: r.comment || '', est: r.est || {}, parts: r.parts || [], by: r.decided_by, at: ts(r.decided_at), completedAt: ts(r.completed_at) }), 'appr', 'inspection_id'],
  profiles: [r => ({ id: r.id, name: r.full_name || r.email || 'User', email: r.email, role: r.role }), 'profiles', 'id'],
  parts: [r => ({ id: r.id, sku: r.sku || '', name: r.name, category: r.category, unit: r.unit || 'pc', qty: num(r.qty), reserved: num(r.reserved), min: num(r.min_qty), defQty: num(r.default_qty) || 1, cost: num(r.cost), price: num(r.price), supplierId: r.supplier_id, links: r.links || [], location: r.location || '' }), 'parts', 'id'],
  suppliers: [r => ({ id: r.id, name: r.name, contact: r.contact || '', phone: r.phone || '', email: r.email || '' }), 'suppliers', 'id'],
  purchase_orders: [r => ({ id: r.id, ref: r.ref || '', supplierId: r.supplier_id, status: r.status, lines: r.lines || [], createdAt: ts(r.created_at), receivedAt: ts(r.received_at) }), 'pos', 'id'],
};
const toInsp = x => ({ id: x.id, rev: x.rev || 0, type: x.type, status: x.status, progress: x.progress || 0, step_name: x.step || null, vehicle: x.vehicle, owner: x.owner, items: x.items, notes: x.notes || '', photo_ids: x.photoIds || [], tech_id: x.techId, created_at: iso(x.createdAt), submitted_at: iso(x.submittedAt), updated_at: new Date().toISOString() });
const toPart = p => ({ id: p.id, sku: p.sku, name: p.name, category: p.category, unit: p.unit, min_qty: +p.min || 0, default_qty: +p.defQty || 1, cost: +p.cost || 0, price: +p.price || 0, supplier_id: p.supplierId || null, links: p.links || [], location: p.location || '' });

/* ---------- auth ---------- */
export async function init() {
  if (SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase) sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return !sb ? 'demo' : 'supabase';
}
async function loadMe(u) {
  const { data } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
  me = { id: u.id, email: u.email, name: (data && data.full_name) || u.email.split('@')[0], role: (data && data.role) || 'technician' };
  return me;
}
export async function session() {
  if (!sb) { me = LS.get('fp_demo_user', null); return me; }
  const { data } = await sb.auth.getSession();
  return data.session ? loadMe(data.session.user) : null;
}
export async function signIn(email, pw) {
  if (!sb) { me = { id: 'demo-user', email, name: email.split('@')[0] || 'Demo', role: 'manager' }; LS.set('fp_demo_user', me); return me; }
  const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
  if (error) throw error; return loadMe(data.user);
}
export async function signUp(email, pw, name) {
  if (!sb) return signIn(email, pw);
  const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { full_name: name }, emailRedirectTo: location.href.split('#')[0] } });
  if (error) throw error;
  return data.session ? loadMe(data.user) : null; // null = check your email to confirm
}
export async function resetPw(email) { if (sb) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }); if (error) throw error; } }
export async function updatePw(pw) { if (!sb) return; const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error; }
export async function signOut() { if (sb) await sb.auth.signOut(); LS.del('fp_demo_user'); me = null; }
export function setDemoRole(role) { if (me && !sb) { me.role = role; LS.set('fp_demo_user', me); DB.profiles[me.id] = { id: me.id, name: me.name, role }; } }

/* ---------- loading & live updates ---------- */
const saveDemo = () => { const { insp, appr, parts, suppliers, pos, moves, settings } = DB; LS.set('fp_db', { insp, appr, parts, suppliers, pos, moves, settings }); };
async function refetch(t) {
  if (t === 'settings') { const { data } = await sb.from('settings').select('*').eq('id', 1).maybeSingle(); if (data) DB.settings = { workshop: data.workshop, phone: data.phone, cur: data.cur }; return; }
  if (t === 'stock_moves') { const { data } = await sb.from('stock_moves').select('*').order('at', { ascending: false }).limit(200); DB.moves = (data || []).map(r => ({ id: r.id, partId: r.part_id, qty: num(r.qty), kind: r.kind, ref: r.ref, by: r.by, at: ts(r.at) })); return; }
  const m = M[t]; if (!m) return;
  let q = sb.from(t).select('*');
  if (t === 'inspections') q = q.order('updated_at', { ascending: false }).limit(500);
  const { data, error } = await q; if (error) return;
  DB[m[1]] = Object.fromEntries((data || []).map(r => { const o = m[0](r); return [o.id, o]; }));
}
const pending = new Set(); let pt = null;
function queue(t) { pending.add(t); clearTimeout(pt); pt = setTimeout(async () => { const ts2 = [...pending]; pending.clear(); await Promise.all(ts2.map(refetch)); emit(); }, 250); }
export async function start() {
  if (!sb) {
    const saved = LS.get('fp_db', null);
    Object.assign(DB, saved || seed());
    Object.assign(PH, LS.get('fp_ph', {}));
    DB.profiles = { [me.id]: { id: me.id, name: me.name, role: me.role } };
    if (!saved) saveDemo();
    emit(); return;
  }
  await Promise.all(['inspections', 'approvals', 'profiles', 'parts', 'suppliers', 'purchase_orders', 'stock_moves', 'settings'].map(refetch));
  sb.channel('fahas-live').on('postgres_changes', { event: '*', schema: 'public' }, p => queue(p.table)).subscribe();
  emit();
}

/* ---------- inspections ---------- */
export async function syncDraft(x) {
  if (!sb) { DB.insp[x.id] = { ...x, updatedAt: Date.now() }; saveDemo(); return; }
  await sb.from('inspections').upsert(toInsp(x));
}
export async function saveInspection(x, photos) {
  if (!sb) {
    DB.insp[x.id] = { ...x, updatedAt: Date.now() };
    Object.entries(photos || {}).forEach(([k, d]) => PH[x.id + '__' + k] = d);
    saveDemo(); LS.set('fp_ph', PH); emit(); return;
  }
  const { error } = await sb.from('inspections').upsert(toInsp(x)); if (error) throw error;
  const rows = Object.entries(photos || {}).map(([k, d]) => ({ key: x.id + '__' + k, inspection_id: x.id, data: d }));
  if (rows.length) { const r = await sb.from('photos').upsert(rows); if (r.error) throw r.error; }
  DB.insp[x.id] = { ...x, updatedAt: Date.now() }; emit();
}
export async function getPhoto(key) {
  if (key in PH) return PH[key]; if (!sb) return null;
  const { data } = await sb.from('photos').select('data').eq('key', key).maybeSingle();
  PH[key] = data ? data.data : null; return PH[key];
}
export async function decide(id, rev, decision, comment, est, parts) {
  if (sb) { const { error } = await sb.rpc('decide_inspection', { p_id: id, p_rev: rev, p_decision: decision, p_comment: comment, p_est: est, p_parts: parts }); if (error) throw error; await Promise.all(['approvals', 'parts', 'stock_moves'].map(refetch)); emit(); return; }
  DB.appr[id] = { id, rev, decision, comment, est, parts: decision === 'approved' ? parts : [], by: me.id, at: Date.now(), completedAt: null };
  if (decision === 'approved') parts.forEach(l => { const p = DB.parts[l.part_id]; if (p) { p.reserved += +l.qty; DB.moves.unshift({ id: newId(), partId: p.id, qty: +l.qty, kind: 'reserve', ref: id, by: me.id, at: Date.now() }); } });
  saveDemo(); emit();
}
export async function completeJob(id) {
  if (sb) { const { error } = await sb.rpc('complete_job', { p_id: id }); if (error) throw error; await Promise.all(['approvals', 'parts', 'stock_moves'].map(refetch)); emit(); return; }
  const a = DB.appr[id]; if (!a || a.completedAt) return;
  a.parts.forEach(l => { const p = DB.parts[l.part_id]; if (p) { p.reserved = Math.max(0, p.reserved - l.qty); p.qty -= +l.qty; DB.moves.unshift({ id: newId(), partId: p.id, qty: +l.qty, kind: 'out', ref: id, by: me.id, at: Date.now() }); } });
  a.completedAt = Date.now(); saveDemo(); emit();
}

/* ---------- inventory ---------- */
export async function savePart(p, initialQty) {
  if (!p.id) p.id = newId();
  if (sb) { const row = toPart(p); if (initialQty != null) row.qty = +initialQty || 0; const { error } = await sb.from('parts').upsert(row); if (error) throw error; await refetch('parts'); emit(); return p; }
  const old = DB.parts[p.id]; DB.parts[p.id] = { ...p, qty: old ? old.qty : (+initialQty || 0), reserved: old ? old.reserved : 0 };
  saveDemo(); emit(); return p;
}
export async function deletePart(id) { if (sb) { const { error } = await sb.from('parts').delete().eq('id', id); if (error) throw error; await refetch('parts'); } else { delete DB.parts[id]; saveDemo(); } emit(); }
export async function adjustStock(id, delta, note) {
  if (sb) { const { error } = await sb.rpc('adjust_stock', { p_part: id, p_delta: delta, p_note: note }); if (error) throw error; await Promise.all(['parts', 'stock_moves'].map(refetch)); emit(); return; }
  DB.parts[id].qty += delta; DB.moves.unshift({ id: newId(), partId: id, qty: delta, kind: 'adjust', ref: note, by: me.id, at: Date.now() }); saveDemo(); emit();
}
export async function saveSupplier(s) {
  if (!s.id) s.id = newId();
  if (sb) { const { error } = await sb.from('suppliers').upsert({ id: s.id, name: s.name, contact: s.contact, phone: s.phone, email: s.email }); if (error) throw error; await refetch('suppliers'); }
  else { DB.suppliers[s.id] = s; saveDemo(); }
  emit(); return s;
}
export async function deleteSupplier(id) { if (sb) { const { error } = await sb.from('suppliers').delete().eq('id', id); if (error) throw error; await refetch('suppliers'); } else { delete DB.suppliers[id]; saveDemo(); } emit(); }
export async function savePO(po) {
  if (!po.id) po.id = newId();
  if (sb) { const { error } = await sb.from('purchase_orders').upsert({ id: po.id, ref: po.ref, supplier_id: po.supplierId || null, status: po.status, lines: po.lines }); if (error) throw error; await refetch('purchase_orders'); }
  else { DB.pos[po.id] = { ...po, createdAt: po.createdAt || Date.now() }; saveDemo(); }
  emit(); return po;
}
export async function deletePO(id) { if (sb) { const { error } = await sb.from('purchase_orders').delete().eq('id', id); if (error) throw error; await refetch('purchase_orders'); } else { delete DB.pos[id]; saveDemo(); } emit(); }
export async function receivePO(id) {
  if (sb) { const { error } = await sb.rpc('receive_po', { p_id: id }); if (error) throw error; await Promise.all(['purchase_orders', 'parts', 'stock_moves'].map(refetch)); emit(); return; }
  const po = DB.pos[id]; if (!po || po.status === 'received') return;
  po.lines.forEach(l => { const p = DB.parts[l.part_id]; if (p) { p.qty += +l.qty; if (l.cost) p.cost = +l.cost; DB.moves.unshift({ id: newId(), partId: p.id, qty: +l.qty, kind: 'in', ref: po.ref, by: me.id, at: Date.now() }); } });
  po.status = 'received'; po.receivedAt = Date.now(); saveDemo(); emit();
}

/* ---------- team & settings ---------- */
export async function setRole(id, role) { if (!sb) return; const { error } = await sb.from('profiles').update({ role }).eq('id', id); if (error) throw error; await refetch('profiles'); emit(); }
export async function saveSettings(s) {
  if (sb) { const { error } = await sb.from('settings').update(s).eq('id', 1); if (error) throw error; }
  DB.settings = { ...DB.settings, ...s }; if (!sb) saveDemo(); emit();
}

/* ---------- demo sample data ---------- */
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
