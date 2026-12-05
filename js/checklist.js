// Checklist definitions, metric specs and wear maths. Edit specs here to match OEM data.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const fmt = (n, d = 0) => Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
export const when = t => t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : when(t); };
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
export const inType = (i, t) => t === 'major' || i.l === 1;
export const itemsFor = t => ALL.filter(i => inType(i, t));
export const secsFor = t => SECTIONS.filter(s => s.items.some(i => inType(i, t)));
export const spec = it => it.sp || (it.k === 'r' ? `Spec ${it.min}–${it.max} ${it.u}` : it.k === 'i' ? `Interval ${fmt(it.iv)} km (check OEM schedule)` : it.k === 's' ? 'Visual wear estimate' : it.k === 'c' ? 'Pass · attention · fail' : `New ${it.nw} ${it.u} · Limit ${it.lim} ${it.u}`);
export const ST = { ok: { t: 'Good', c: 'var(--ok)', rgb: [0, 160, 90] }, mon: { t: 'Monitor', c: 'var(--mon)', rgb: [230, 150, 0] }, rep: { t: 'Replace', c: 'var(--rep)', rgb: [230, 38, 31] }, na: { t: 'N/A', c: 'var(--mut)', rgb: [120, 128, 140] } };
export const CHK = { p: 'Pass', a: 'Attention', f: 'Fail' };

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
export const action = (it, e) => !e ? '' : e.st === 'na' ? 'Not applicable' : e.st === 'rep' ? (it.k === 'i' ? 'Overdue · replace now' : 'Replace now') : e.st === 'mon' ? 'Monitor · recheck next service' : 'No action needed';
export function reading(it, val, odo) {
  if (!val) return '—'; if (val.na) return 'N/A';
  if (it.k === 'c') return CHK[val.v] || '—';
  if (it.k === 's') return val.v === '' || val.v == null ? '—' : `${val.v} % worn`;
  if (it.k === 'i') { const last = +val.v; return `Last at ${fmt(last)} km · ${fmt(Math.max(0, odo - last))} km ago`; }
  return val.v === '' || val.v == null ? '—' : `${val.v} ${it.u}`;
}
export function summarize(x) {
  const odo = +(x.vehicle || {}).odo, rows = [], rep = [], mon = []; let sum = 0, n = 0, ok = 0, na = 0, done = 0;
  itemsFor(x.type).forEach(it => {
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
