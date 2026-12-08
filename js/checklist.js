// Checklist definitions, metric specs and wear maths. Edit specs here to match OEM data.
import { lang, locale } from './i18n.js?v=202612081556';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const fmt = (n, d = 0) => Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
export const when = (t, l) => t ? new Date(t).toLocaleString(locale(l), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000), ar = lang() === 'ar'; if (m < 1) return ar ? 'الآن' : 'just now'; if (m < 60) return ar ? `قبل ${m} دقيقة` : `${m} min ago`; if (m < 1440) return ar ? `قبل ${Math.round(m / 60)} ساعة` : `${Math.round(m / 60)} h ago`; return when(t); };
export const isToday = t => t && new Date(t).toDateString() === new Date().toDateString();
export const jobNo = x => { const d = new Date(x.createdAt || Date.now()); return `VI-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(x.id).slice(-4).toUpperCase()}`; };
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2));

/* [id, name, kind, spec, level]  kind m=measure r=range i=interval s=visual c=check · level 1=minor+major, 2=major only */
export const SECTIONS = [
  { id: 'tyr', n: 'Tyres & wheels', items: [
    ['tfl', 'Tread depth, front left', 'm', { u: 'mm', nw: 8, lim: 1.6, st: .1, sp: 'New 8 mm · Legal min 1.6 mm' }, 1],
    ['tfr', 'Tread depth, front right', 'm', { u: 'mm', nw: 8, lim: 1.6, st: .1, sp: 'New 8 mm · Legal min 1.6 mm' }, 1],
    ['trl', 'Tread depth, rear left', 'm', { u: 'mm', nw: 8, lim: 1.6, st: .1, sp: 'New 8 mm · Legal min 1.6 mm' }, 1],
    ['trr', 'Tread depth, rear right', 'm', { u: 'mm', nw: 8, lim: 1.6, st: .1, sp: 'New 8 mm · Legal min 1.6 mm' }, 1],
    ['tpr', 'Tyre pressure, cold (lowest tyre)', 'r', { u: 'kPa', min: 220, max: 250, st: 5 }, 1],
    ['tsp', 'Spare wheel / repair kit', 'c', {}, 1],
    ['tage', 'Tyre age from DOT code', 'm', { u: 'yrs', nw: 0, lim: 6, st: .5, sp: 'Replace at 6 years' }, 2],
    ['twn', 'Wheel nut torque', 'r', { u: 'N·m', min: 110, max: 140, st: 5, sp: 'Spec 110–140 N·m (check OEM)' }, 2]] },
  { id: 'brk', n: 'Brakes', items: [
    ['bpf', 'Brake pads, front', 'm', { u: 'mm', nw: 12, lim: 3, st: .5, sp: 'New 12 mm · Min 3 mm' }, 1],
    ['bpr', 'Brake pads, rear', 'm', { u: 'mm', nw: 10, lim: 3, st: .5, sp: 'New 10 mm · Min 3 mm' }, 1],
    ['bfl', 'Brake fluid moisture', 'm', { u: '%', nw: 0, lim: 3, st: .5, sp: 'Good ≤1 % · Replace at 3 %' }, 1],
    ['bhb', 'Parking brake operation', 'c', {}, 1],
    ['bdf', 'Brake disc thickness, front', 'm', { u: 'mm', nw: 28, lim: 26, st: .1, sp: 'Nominal 28 mm · Min 26 mm (disc stamp)' }, 2],
    ['bdr', 'Brake disc thickness, rear', 'm', { u: 'mm', nw: 12, lim: 10, st: .1, sp: 'Nominal 12 mm · Min 10 mm (disc stamp)' }, 2],
    ['bln', 'Brake lines & hoses', 'c', {}, 2]] },
  { id: 'eng', n: 'Engine & fluids', items: [
    ['eol', 'Engine oil life remaining', 'm', { u: '%', nw: 100, lim: 0, st: 5, sp: 'From service monitor · 100 % = fresh' }, 1],
    ['eolv', 'Engine oil level & condition', 'c', {}, 1],
    ['ecf', 'Coolant freeze protection', 'm', { u: '°C', nw: -40, lim: -25, st: 1, sp: 'Target −40 °C · Replace above −25 °C' }, 1],
    ['ecl', 'Coolant level & hoses', 'c', {}, 1],
    ['eaf', 'Engine air filter', 's', {}, 1],
    ['elk', 'Oil & fluid leaks', 'c', {}, 1],
    ['edb', 'Drive belt (cracks, glazing)', 's', {}, 2],
    ['esp', 'Spark plug gap', 'r', { u: 'mm', min: .8, max: 1.1, st: .05 }, 2],
    ['emt', 'Engine & gearbox mounts', 's', {}, 2],
    ['eps', 'Power steering fluid', 'c', {}, 2]] },
  { id: 'bat', n: 'Battery & electrical', items: [
    ['bv', 'Battery resting voltage', 'r', { u: 'V', min: 12.4, max: 13.2, st: .1 }, 1],
    ['bsoh', 'Battery state of health (tester)', 'm', { u: '%', nw: 100, lim: 60, st: 1, sp: 'New 100 % · Replace below 60 %' }, 1],
    ['bterm', 'Battery terminals & clamp', 'c', {}, 1],
    ['bobd', 'OBD fault code scan', 'c', {}, 1],
    ['bchg', 'Charging voltage, engine running', 'r', { u: 'V', min: 13.8, max: 14.7, st: .1 }, 2]] },
  { id: 'sus', n: 'Steering & suspension', items: [
    ['sal', 'Steering pull / alignment', 'c', {}, 1],
    ['sfp', 'Steering free play at rim', 'm', { u: 'mm', nw: 0, lim: 30, st: 1, sp: 'Max 30 mm' }, 2],
    ['ssh', 'Shock absorbers (bounce, leaks)', 's', {}, 2],
    ['sbj', 'Ball joints & tie-rod ends', 'c', {}, 2],
    ['scv', 'CV joint boots', 's', {}, 2],
    ['swb', 'Wheel bearing axial play', 'm', { u: 'mm', nw: 0, lim: .05, st: .01, sp: 'Max 0.05 mm' }, 2],
    ['sbu', 'Suspension bushes', 's', {}, 2]] },
  { id: 'cab', n: 'Lights, wipers & cabin', items: [
    ['lex', 'Exterior lights & indicators', 'c', {}, 1],
    ['lwb', 'Wiper blades', 's', {}, 1],
    ['lwf', 'Washer fluid', 'c', {}, 1],
    ['lhn', 'Horn', 'c', {}, 1],
    ['lac', 'A/C vent outlet temperature', 'm', { u: '°C', nw: 4, lim: 12, st: .5, sp: 'Good ≤6 °C · Fail above 12 °C' }, 1],
    ['lcf', 'Cabin air filter', 's', {}, 1],
    ['lws', 'Windscreen chips & cracks', 'c', {}, 1],
    ['lsb', 'Seat belts & airbag light', 'c', {}, 2]] },
  { id: 'und', n: 'Underbody & exhaust', items: [
    ['uex', 'Exhaust leaks & noise', 'c', {}, 2],
    ['uem', 'Exhaust mounts & hangers', 's', {}, 2],
    ['ufl', 'Fuel lines & tank', 'c', {}, 2],
    ['uco', 'Underbody corrosion', 's', {}, 2],
    ['ucl', 'Clutch / transmission operation', 'c', {}, 2]] },
  { id: 'int', n: 'Service intervals', items: [
    ['itb', 'Timing belt', 'i', { iv: 100000 }, 2],
    ['isp', 'Spark plugs', 'i', { iv: 60000 }, 2],
    ['iatf', 'Transmission fluid', 'i', { iv: 60000 }, 2],
    ['icl', 'Coolant change', 'i', { iv: 80000 }, 2],
    ['iff', 'Fuel filter', 'i', { iv: 40000 }, 2]] },
  { id: 'rd', n: 'Road test', items: [
    ['rpe', 'Engine performance & idle', 'c', {}, 2],
    ['rgb', 'Gear shifting', 'c', {}, 2],
    ['rbr', 'Braking performance', 'c', {}, 2],
    ['rst', 'Straight-line tracking', 'c', {}, 2],
    ['rns', 'Unusual noise / vibration', 'c', {}, 2]] }];

export const ALL = [];
SECTIONS.forEach(s => { s.items = s.items.map(([id, n, k, o, l]) => { const it = { id, n, k, l, sec: s.id, ...o }; ALL.push(it); return it; }); });
export const BY = Object.fromEntries(ALL.map(i => [i.id, i]));
export const SEC = Object.fromEntries(SECTIONS.map(s => [s.id, s]));
// Each workshop can change the checklist (admin → Workshops → Checklist). Tests are switched off, never deleted,
// so older reports still show every check they had.
const DEF = JSON.parse(JSON.stringify(SECTIONS));
export const defaultChecklist = () => JSON.parse(JSON.stringify(DEF));
export function applyChecklist(ck) {
  const src = Array.isArray(ck) && ck.length ? ck : DEF;
  SECTIONS.length = 0; ALL.length = 0;
  src.forEach(s0 => {
    const s = { ...s0, items: [] }; SECTIONS.push(s); SEC[s.id] = s;
    (s0.items || []).forEach(i0 => { const it = { ...i0, sec: s.id, off: !!(i0.off || s0.off) }; s.items.push(it); BY[it.id] = it; if (!it.off) ALL.push(it); });
  });
}
export const inType = (i, t) => !i.off && (t === 'major' || i.l === 1);
export const itemsFor = t => ALL.filter(i => inType(i, t));
export const secsFor = t => SECTIONS.filter(s => !s.off && s.items.some(i => inType(i, t)));
const AR_SEC = { tyr: 'الإطارات والعجلات', brk: 'الفرامل', eng: 'المحرك والسوائل', bat: 'البطارية والكهرباء', sus: 'التوجيه والتعليق', cab: 'الأضواء والمساحات والمقصورة', und: 'أسفل الهيكل والعادم', int: 'فترات الصيانة', rd: 'تجربة القيادة' };
const AR_N = { tfl: 'عمق مداس الإطار، أمامي يسار', tfr: 'عمق مداس الإطار، أمامي يمين', trl: 'عمق مداس الإطار، خلفي يسار', trr: 'عمق مداس الإطار، خلفي يمين', tpr: 'ضغط الإطارات على البارد (أقل إطار)', tsp: 'الإطار الاحتياطي أو عدة الإصلاح', tage: 'عمر الإطار من تاريخ التصنيع', twn: 'عزم ربط صواميل العجلات',
  bpf: 'فحمات الفرامل، أمامي', bpr: 'فحمات الفرامل، خلفي', bfl: 'نسبة الرطوبة في زيت الفرامل', bhb: 'عمل فرامل اليد', bdf: 'سماكة أقراص الفرامل، أمامي', bdr: 'سماكة أقراص الفرامل، خلفي', bln: 'خطوط وخراطيم الفرامل',
  eol: 'العمر المتبقي لزيت المحرك', eolv: 'مستوى وحالة زيت المحرك', ecf: 'حماية سائل التبريد من التجمد', ecl: 'مستوى سائل التبريد والخراطيم', eaf: 'فلتر هواء المحرك', elk: 'تسريبات الزيت والسوائل', edb: 'سير المحرك (تشققات، لمعان)', esp: 'فتحة شمعات الإشعال', emt: 'قواعد المحرك وناقل الحركة', eps: 'زيت نظام التوجيه',
  bv: 'جهد البطارية في وضع السكون', bsoh: 'صحة البطارية (جهاز الفحص)', bterm: 'أقطاب البطارية والمثبت', bobd: 'فحص أكواد الأعطال بالكمبيوتر', bchg: 'جهد الشحن والمحرك يعمل',
  sal: 'انحراف المقود / الميزانية', sfp: 'الخلوص الحر لعجلة القيادة', ssh: 'ممتصات الصدمات (الارتداد، التسريب)', sbj: 'الكرات وأطراف المقود', scv: 'أغطية مفاصل الدوران', swb: 'الخلوص المحوري لرمان بلي العجلات', sbu: 'جلب نظام التعليق',
  lex: 'الأضواء الخارجية والإشارات', lwb: 'شفرات المساحات', lwf: 'سائل غسيل الزجاج', lhn: 'البوق', lac: 'حرارة هواء المكيف عند الفتحات', lcf: 'فلتر هواء المقصورة', lws: 'خدوش وتشققات الزجاج الأمامي', lsb: 'أحزمة الأمان ولمبة الوسائد الهوائية',
  uex: 'تسريب وضجيج العادم', uem: 'حوامل وعلّاقات العادم', ufl: 'خطوط الوقود والخزان', uco: 'الصدأ أسفل الهيكل', ucl: 'عمل الكلتش / ناقل الحركة',
  itb: 'سير التوقيت', isp: 'شمعات الإشعال', iatf: 'زيت ناقل الحركة', icl: 'تغيير سائل التبريد', iff: 'فلتر الوقود',
  rpe: 'أداء المحرك والدوران الحر', rgb: 'تبديل السرعات', rbr: 'أداء الفرامل', rst: 'الثبات على خط مستقيم', rns: 'أصوات أو اهتزازات غير طبيعية' };
const TREAD_AR = 'جديد 8 ملم · الحد القانوني 1.6 ملم';
const AR_SP = { tfl: TREAD_AR, tfr: TREAD_AR, trl: TREAD_AR, trr: TREAD_AR, tage: 'يُستبدل عند 6 سنوات', twn: 'المواصفة 110–140 نيوتن·م (راجع الشركة المصنعة)', bpf: 'جديد 12 ملم · الحد الأدنى 3 ملم', bpr: 'جديد 10 ملم · الحد الأدنى 3 ملم', bfl: 'جيد حتى 1 % · يُستبدل عند 3 %', bdf: 'الاسمي 28 ملم · الأدنى 26 ملم (مختوم على القرص)', bdr: 'الاسمي 12 ملم · الأدنى 10 ملم (مختوم على القرص)', eol: 'من مؤشر الصيانة · 100 % = زيت جديد', ecf: 'المستهدف −40 °م · يُستبدل فوق −25 °م', bsoh: 'جديدة 100 % · تُستبدل تحت 60 %', sfp: 'الحد الأقصى 30 ملم', swb: 'الحد الأقصى 0.05 ملم', lac: 'جيد حتى 6 °م · عطل فوق 12 °م' };
const AR_U = { mm: 'ملم', km: 'كم', kPa: 'كيلوباسكال', V: 'فولت', '°C': '°م', '%': '%', yrs: 'سنوات', 'N·m': 'نيوتن·م' };
export const L = l => l || lang();
export const itName = (it, l) => L(l) === 'ar' ? it.ar || AR_N[it.id] || it.n : it.n;
export const secName = (s, l) => L(l) === 'ar' ? s.ar || AR_SEC[s.id] || s.n : s.n;
export const unitL = (u, l) => L(l) === 'ar' ? AR_U[u] || u : u;
export function spec(it, l) {
  const ar = L(l) === 'ar';
  if (ar && it.spAr) return it.spAr;
  if (ar && AR_SP[it.id] && !it.custom && !it.edited) return AR_SP[it.id];
  if (!ar && it.sp) return it.sp;
  const u = unitL(it.u, l);
  if (it.k === 'r') return ar ? `المواصفة ${it.min}–${it.max} ${u}` : `Spec ${it.min}–${it.max} ${u}`;
  if (it.k === 'i') return ar ? `كل ${fmt(it.iv)} كم (راجع جدول الشركة المصنعة)` : `Interval ${fmt(it.iv)} km (check OEM schedule)`;
  if (it.k === 's') return ar ? 'تقدير بصري للتآكل' : 'Visual wear estimate';
  if (it.k === 'c') return ar ? 'سليم · يحتاج انتباه · عطل' : 'Pass · attention · fail';
  return ar ? `جديد ${it.nw} ${u} · الحد ${it.lim} ${u}` : `New ${it.nw} ${u} · Limit ${it.lim} ${u}`;
}
export const ST = { ok: { t: 'Good', ar: 'جيد', c: 'var(--ok)', rgb: [0, 160, 90] }, mon: { t: 'Monitor', ar: 'مراقبة', c: 'var(--mon)', rgb: [230, 150, 0] }, rep: { t: 'Replace', ar: 'استبدال', c: 'var(--rep)', rgb: [230, 38, 31] }, na: { t: 'N/A', ar: 'لا ينطبق', c: 'var(--mut)', rgb: [120, 128, 140] } };
export const stLabel = (st, l) => L(l) === 'ar' ? ST[st].ar : ST[st].t;
export const CHK = { p: 'Pass', a: 'Attention', f: 'Fail' };
const CHK_AR = { p: 'سليم', a: 'يحتاج انتباه', f: 'عطل' };
export const chkLabel = (c, l) => L(l) === 'ar' ? CHK_AR[c] : CHK[c];

export function ev(it, val, odo) {
  if (!val) return null; if (val.na) return { w: null, st: 'na' };
  const raw = val.v; if (raw === '' || raw == null) return null;
  let w;
  if (it.k === 'c') { w = { p: 0, a: 60, f: 100 }[raw]; if (w == null) return null; }
  else {
    const v = +raw; if (!isFinite(v)) return null;
    if (it.k === 'm') w = (it.nw - v) / (it.nw - it.lim) * 100;
    else if (it.k === 'r') { if (v >= it.min && v <= it.max) w = 0; else { const d = v < it.min ? it.min - v : v - it.max; w = d <= (it.max - it.min) * .25 ? 60 : 100; } }
    else if (it.k === 'i') { if (!odo) return null; w = (odo - v) / it.iv * 100; }
    else w = v;
  }
  w = clamp(w, 0, 100);
  return { w, st: w >= 80 ? 'rep' : w >= 50 ? 'mon' : 'ok' };
}
export function action(it, e, l) {
  if (!e) return ''; const ar = L(l) === 'ar';
  if (e.st === 'na') return ar ? 'لا ينطبق' : 'Not applicable';
  if (e.st === 'rep') return it.k === 'i' ? (ar ? 'متأخر · استبدال الآن' : 'Overdue · replace now') : (ar ? 'استبدال الآن' : 'Replace now');
  if (e.st === 'mon') return ar ? 'مراقبة · إعادة الفحص في الصيانة القادمة' : 'Monitor · recheck next service';
  return ar ? 'لا يلزم إجراء' : 'No action needed';
}
export function reading(it, val, odo, l) {
  const ar = L(l) === 'ar';
  if (!val) return '—'; if (val.na) return ar ? 'لا ينطبق' : 'N/A';
  if (it.k === 'c') return chkLabel(val.v, l) || '—';
  if (val.v === '' || val.v == null) return '—';
  if (it.k === 's') return ar ? `تآكل ${val.v} %` : `${val.v} % worn`;
  if (it.k === 'i') { const last = +val.v, since = fmt(Math.max(0, odo - last)); return ar ? `آخر تغيير عند ${fmt(last)} كم · منذ ${since} كم` : `Last at ${fmt(last)} km · ${since} km ago`; }
  return `${val.v} ${unitL(it.u, l)}`;
}
// Replacement price options for each Replace item: original (OEM), aftermarket, used, plus labour.
export const TIERS = [['oem', 'Original', 'أصلي'], ['aft', 'Aftermarket', 'تجاري'], ['used', 'Used', 'مستعمل']];
const n0 = v => (v === '' || v == null || !isFinite(+v)) ? 0 : +v;
// Totals for each price option. A blank option uses the original price (e.g. no used part for brakes);
// items priced with one figure (e.g. Monitor items) count in all three.
export function estTotals(a) {
  const e3 = (a && a.est3) || {}, e1 = (a && a.est) || {}, t = { oem: 0, aft: 0, used: 0, has: false };
  Object.entries(e3).forEach(([, p]) => { if (!p) return; const base = n0(p.oem) || n0(p.aft) || n0(p.used); if (!base && !n0(p.lab)) return; t.has = true; TIERS.forEach(([k]) => { t[k] += (n0(p[k]) || base) + n0(p.lab); }); });
  Object.entries(e1).forEach(([id, v]) => { if (e3[id]) return; if (n0(v)) { TIERS.forEach(([k]) => { t[k] += n0(v); }); t.has = true; } });
  return t;
}
export function summarize(x) {
  const odo = +(x.vehicle || {}).odo, rows = [], rep = [], mon = []; let sum = 0, n = 0, ok = 0, na = 0, done = 0;
  (Array.isArray(x.ck) ? x.ck.map(id => BY[id]).filter(Boolean) : itemsFor(x.type)).forEach(it => {
    const val = (x.items || {})[it.id], e = ev(it, val, odo), r = { it, val, e }; rows.push(r);
    if (e) { done++; if (e.st === 'na') na++; else { sum += e.w; n++; if (e.st === 'rep') rep.push(r); else if (e.st === 'mon') mon.push(r); else ok++; } }
  });
  return { rows, rep, mon, ok, na, done, total: rows.length, score: n ? Math.round(100 - sum / n) : 0 };
}
export const scoreCol = s => s >= 75 ? 'var(--ok)' : s >= 50 ? 'var(--mon)' : 'var(--rep)';
export const scoreRgb = s => s >= 75 ? ST.ok.rgb : s >= 50 ? ST.mon.rgb : ST.rep.rgb;

const YR = 'ABCDEFGHJKLMNPRSTVWXY';
const WMI = { JT: 'Toyota', MR0: 'Toyota', JN: 'Nissan', JHM: 'Honda', JMZ: 'Mazda', JA: 'Mitsubishi', JS: 'Suzuki', KMH: 'Hyundai', KNA: 'Kia', KND: 'Kia', WBA: 'BMW', WBS: 'BMW', WDD: 'Mercedes-Benz', W1K: 'Mercedes-Benz', WVW: 'Volkswagen', WAU: 'Audi', WP0: 'Porsche', SAL: 'Land Rover', SAJ: 'Jaguar', '1FA': 'Ford', '1FT': 'Ford', '1G': 'Chevrolet', '2T': 'Toyota', LVS: 'Ford', LSG: 'GM', VF1: 'Renault', ZFA: 'Fiat', YV1: 'Volvo', L6T: 'Geely', LGX: 'BYD' };
export function vinInfo(v) {
  v = (v || '').toUpperCase(); if (v.length < 10) return {};
  const c = v[9]; let year = '';
  if (/[1-9]/.test(c)) year = 2000 + +c; else { const i = YR.indexOf(c); if (i >= 0) year = 2010 + i; }
  return { year, make: WMI[v.slice(0, 3)] || WMI[v.slice(0, 2)] || '' };
}
const SU_AR = { pc: 'حبة', set: 'طقم', pair: 'زوج', kit: 'طقم', L: 'لتر', ml: 'مل', kg: 'كجم', m: 'متر' };
export const stockUnit = (u, l) => L(l) === 'ar' ? SU_AR[u] || u : u;
