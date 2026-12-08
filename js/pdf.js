// PDF reports in English or Arabic (right-to-left), using IBM Plex Sans Arabic for both scripts.
import { SECTIONS, ST, spec, reading, action, summarize, scoreRgb, itemsFor, TIERS, estTotals, secsFor, inType, fmt, when, jobNo, BY, itName, secName, stLabel, unitL } from './checklist.js?v=202612081556';
import { DB, getPhoto } from './data.js?v=202612081556';
import { BRAND } from './config.js?v=202612081556';
import { t, locale } from './i18n.js?v=202612081556';

let FONT = null;
async function loadFont() {
  if (FONT !== null) return FONT;
  try {
    const get = async f => { const r = await fetch(new URL('../assets/fonts/' + f, import.meta.url)); if (!r.ok) throw 0; const u = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    FONT = await Promise.all([get('IBMPlexSansArabic-Regular.ttf'), get('IBMPlexSansArabic-Bold.ttf')]);
  } catch (e) { FONT = false; }
  return FONT;
}
const latin = s => String(s ?? '').replace(/[−–—]/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/[“”]/g, '"').replace(/[^\x00-\xFF]/g, '');
const imgSize = d => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r([4, 3]); i.src = d; });

async function setup(l) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const f = await loadFont();
  if (f) { doc.addFileToVFS('pr.ttf', f[0]); doc.addFont('pr.ttf', 'Plex', 'normal'); doc.addFileToVFS('pb.ttf', f[1]); doc.addFont('pb.ttf', 'Plex', 'bold'); }
  const ar = l === 'ar' && !!f, FN = f ? 'Plex' : 'helvetica';
  const P = s => f ? String(s ?? '') : latin(s);
  const X = x => ar ? 210 - x : x;
  const AL = a => !ar ? a : a === 'right' ? 'left' : a === 'center' ? 'center' : 'right';
  const RX = (x, w) => ar ? 210 - x - w : x;
  const txt = (s, x, y, o = {}) => doc.text(P(s), X(x), y, { ...o, align: AL(o.align || 'left') });
  const font = (st = 'normal', sz) => { doc.setFont(FN, st); if (sz) doc.setFontSize(sz); };
  const T = (s, v) => t(s, v, ar ? 'ar' : 'en');
  return { doc, ar, FN, P, X, AL, RX, txt, font, T, L: ar ? 'ar' : 'en' };
}
function head(k, title, sub) {
  const { doc, txt, font } = k;
  doc.setFillColor(14, 17, 22); doc.rect(0, 0, 210, 30, 'F'); doc.setFillColor(10, 92, 255); doc.rect(0, 30, 210, 1.6, 'F');
  doc.setTextColor(255); font('bold', 16); txt(DB.settings.workshop || BRAND.name, 14, 13);
  font('normal', 10); txt(title, 14, 20); doc.setTextColor(185, 194, 205); txt(sub, 14, 25.5);
}
function foot(k) {
  const { doc, txt, font, T } = k, n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); font('normal', 8); doc.setTextColor(120); txt(`${DB.settings.workshop}${DB.settings.phone ? '  |  ' + DB.settings.phone : ''}  |  ${T('Powered by {b}', { b: k.ar ? BRAND.ar : BRAND.name })}`, 14, 290); txt(T('Page {i} of {n}', { i, n }), 196, 290, { align: 'right' }); }
}
// Build an autotable whose columns read right-to-left in Arabic.
function table(k, opts, cols, rows) {
  const { ar, FN } = k, cs = ar ? [...cols].reverse() : cols;
  const columnStyles = {}; cs.forEach(c => { columnStyles[c.key] = { ...(c.w ? { cellWidth: c.w } : {}), halign: c.align || (ar ? 'right' : 'left'), ...(c.bold ? { fontStyle: 'bold' } : {}) }; });
  const body = rows.map(r => {
    if (r.section) { const o = {}; o[cs[0].key] = { content: r.section, colSpan: cs.length, styles: { fillColor: [236, 239, 243], fontStyle: 'bold', textColor: 20, halign: ar ? 'right' : 'left' } }; return o; }
    return r;
  });
  return k.doc.autoTable({ ...opts, columns: cs.map(c => ({ header: c.h, dataKey: c.key })), body, columnStyles, styles: { font: FN, ...(opts.styles || {}) }, headStyles: { font: FN, fontStyle: 'bold', halign: ar ? 'right' : 'left', ...(opts.headStyles || {}) } });
}

// Price options in one table cell: Original / Aftermarket / Used (+ labour).
function estCell(p, ar) {
  const L3 = ar ? { oem: 'أصلي', aft: 'تجاري', used: 'مستعمل', lab: 'عمالة' } : { oem: 'Orig', aft: 'Aftm', used: 'Used', lab: '+Lab' };
  return ['oem', 'aft', 'used', 'lab'].filter(k => +p[k]).map(k => `${L3[k]} ${fmt(+p[k], 0)}`).join('\n');
}
export async function buildReport(x, nameOf, l = 'en') {
  const k = await setup(l), { doc, ar, txt, font, T, RX, P, L } = k;
  const s = summarize(x), a = DB.appr[x.id] || {}, odo = +x.vehicle.odo, est = a.est || {}, cur = DB.settings.cur;
  const partOf = Object.fromEntries((a.parts || []).map(p => [p.item_id, p]));
  const ok = a.decision === 'approved', badge = ok ? [T('APPROVED'), [0, 160, 90]] : a.decision === 'returned' ? [T('RETURNED'), [230, 38, 31]] : [T('AWAITING APPROVAL'), [230, 150, 0]];
  head(k, T(x.type === 'major' ? 'Major vehicle inspection report' : 'Minor vehicle inspection report'), `${T('Job')} ${jobNo(x)}  |  ${T('Inspected')} ${when(x.submittedAt, L)}${ok ? `  |  ${T('Approved')} ${when(a.at, L)}` : ''}`);
  doc.setFillColor(...badge[1]); doc.roundedRect(RX(150, 46), 9, 46, 12, 2, 2, 'F'); doc.setTextColor(255); font('bold', ok ? 11 : 9); doc.text(P(badge[0]), RX(150, 46) + 23, 16.6, { align: 'center' });
  const info = [[T('Vehicle'), [x.vehicle.year, x.vehicle.make, x.vehicle.model].filter(Boolean).join(' ') || '-', T('Owner'), x.owner.name], [T('Plate'), x.vehicle.plate, T('Mobile'), ((x.owner.cc && !/^\+/.test(x.owner.phone || '') ? x.owner.cc + ' ' : '') + (x.owner.phone || ''))], [T('Chassis no.'), x.vehicle.vin || '-', T('Email'), x.owner.email || '-'], [T('Odometer'), `${fmt(odo)} ${unitL('km', L)}`, T('Fuel'), T(x.vehicle.fuel || 'Petrol')], [T('Technician'), nameOf(x.techId), T('Approved by'), ok ? nameOf(a.by) : T('Awaiting approval')]];
  table(k, { startY: 37, theme: 'plain', styles: { fontSize: 9, cellPadding: 1.3, textColor: 30 } }, [{ key: 'l1', w: 26, bold: true }, { key: 'v1' }, { key: 'l2', w: 26, bold: true }, { key: 'v2' }], info.map(r => ({ l1: P(r[0]), v1: P(r[1]), l2: P(r[2]), v2: P(r[3]) })));
  let y = doc.lastAutoTable.finalY + 5; const c = scoreRgb(s.score);
  doc.setDrawColor(225); doc.setLineWidth(.3); doc.roundedRect(14, y, 182, 32, 3, 3);
  const cx = ar ? 210 - 31 : 31;
  doc.setDrawColor(...c); doc.setLineWidth(2.6); doc.circle(cx, y + 16, 11); doc.setTextColor(...c); font('bold', 18); doc.text(String(s.score), cx, y + 18, { align: 'center' }); font('normal', 7); doc.setTextColor(100); doc.text(P(T('HEALTH')), cx, y + 23, { align: 'center' });
  const three0 = Object.keys(a.est3 || {}).length > 0, bw = three0 ? 27 : 32, bs = three0 ? 29.5 : 36;
  [[s.rep.length, stLabel('rep', L), ST.rep.rgb], [s.mon.length, stLabel('mon', L), ST.mon.rgb], [s.ok, stLabel('ok', L), ST.ok.rgb]].forEach(([n, lb, col], i) => {
    const bx = RX(50 + i * bs, bw); doc.setFillColor(...col); doc.roundedRect(bx, y + 6, bw, 20, 2, 2, 'F'); doc.setTextColor(255); font('bold', 15);
    doc.text(String(n), ar ? bx + bw - 4 : bx + 4, y + 15, { align: ar ? 'right' : 'left' }); font('normal', 8); doc.text(P(lb), ar ? bx + bw - 4 : bx + 4, y + 22, { align: ar ? 'right' : 'left' });
  });
  const tot = Object.values(est).reduce((tt, v) => tt + (+v || 0), 0), e3 = a.est3 || {}, tt3 = estTotals(a), three = Object.keys(e3).length > 0;
  doc.setTextColor(30);
  if (three) {
    font('normal', 7.5); txt(T('Estimated total'), 190, y + 7, { align: 'right' });
    TIERS.forEach(([k, en, arl], i) => { font('normal', 8); doc.setTextColor(90); txt(ar ? arl : en, 143, y + 13.5 + i * 6, { align: 'left' }); font('bold', 10.5); doc.setTextColor(30); txt(`${fmt(tt3[k], 2)} ${cur}`, 190, y + 13.5 + i * 6, { align: 'right' }); });
  } else { font('normal', 8); txt(T('Estimated total'), 190, y + 12, { align: 'right' }); font('bold', 14); txt(tot ? `${fmt(tot, 2)} ${cur}` : '-', 190, y + 20, { align: 'right' }); }
  font('normal');
  if (a.validUntil && (three || tot)) { font('normal', 7.5); doc.setTextColor(110); txt(T('Prices valid until {d}', { d: new Date(a.validUntil).toLocaleDateString(locale(L), { day: 'numeric', month: 'long', year: 'numeric' }) }), 190, y + 36.5, { align: 'right' }); doc.setTextColor(30); y += 4; }
  y += 38;
  const rows = [];
  SECTIONS.forEach(sec => {
    const rs = s.rows.filter(r => r.it.sec === sec.id); if (!rs.length) return;
    rows.push({ section: P(secName(sec, L)) });
    rs.forEach(r => {
      const e = r.e || { st: 'na', w: null }, pl = partOf[r.it.id], part = pl && DB.parts[pl.part_id];
      rows.push({ chk: P(itName(r.it, L) + (r.val && r.val.note ? `\n${T('Note')}: ${r.val.note}` : '')), spec: P(spec(r.it, L)), rd: P(reading(r.it, r.val, odo, L)), wear: e.w == null ? '-' : (r.it.k === 'r' ? T(e.w === 0 ? 'In spec' : 'Out') : Math.round(e.w) + '%'), st: P(stLabel(e.st, L)), _st: e.st, _w: e.w, _k: r.it.k, act: P(action(r.it, r.e, L) + (part ? `\n${part.name} × ${pl.qty}` : '')), est: e3[r.it.id] ? P(estCell(e3[r.it.id], ar)) : est[r.it.id] ? fmt(est[r.it.id], 2) : '' });
    });
  });
  table(k, {
    startY: y, styles: { fontSize: 7.4, cellPadding: 1.6, valign: 'middle' }, headStyles: { fillColor: [14, 17, 22], textColor: 255 }, margin: { left: 14, right: 14, bottom: 16 },
    didParseCell: d => { if (d.section !== 'body') return; const raw = d.row.raw; if (d.column.dataKey === 'st' && raw._st) d.cell.styles.textColor = ST[raw._st].rgb; if (d.column.dataKey === 'wear') d.cell.styles.cellPadding = { top: 1.6, bottom: 3, left: 1.6, right: 1.6 }; },
    didDrawCell: d => { if (d.section !== 'body' || d.column.dataKey !== 'wear') return; const raw = d.row.raw; if (raw._w == null || raw._k === 'r') return; const v = raw._w, kk = v >= 80 ? 'rep' : v >= 50 ? 'mon' : 'ok', w = d.cell.width - 3, yy = d.cell.y + d.cell.height - 2; doc.setFillColor(225, 228, 233); doc.rect(d.cell.x + 1.5, yy, w, 1, 'F'); doc.setFillColor(...ST[kk].rgb); doc.rect(ar ? d.cell.x + 1.5 + w - w * v / 100 : d.cell.x + 1.5, yy, w * v / 100, 1, 'F'); },
  }, [{ key: 'chk', h: P(T('Check')), w: 37 }, { key: 'spec', h: P(T('Spec')), w: 30 }, { key: 'rd', h: P(T('Reading')) }, { key: 'wear', h: P(T('Wear')), w: 14, align: 'center' }, { key: 'st', h: P(T('Status')), w: 16, bold: true }, { key: 'act', h: P(T('Action')) }, { key: 'est', h: `${P(T('Est.'))} ${cur}`, w: 25, align: 'center' }], rows);
  y = doc.lastAutoTable.finalY + 6;
  [x.notes && [T('Technician notes'), x.notes], a.comment && [T('Workshop note'), a.comment]].filter(Boolean).forEach(([h, tx]) => {
    if (y > 260) { doc.addPage(); y = 20; }
    font('bold', 10); doc.setTextColor(20); txt(h, 14, y); font('normal', 9);
    const ls = doc.splitTextToSize(P(tx), 182); doc.text(ls, k.X(14), y + 5, { align: k.AL('left') }); y += 8 + ls.length * 4.4;
  });
  const ph = []; for (const id of x.photoIds || []) { const d = await getPhoto(x.id + '__' + id); if (d && BY[id]) ph.push([itName(BY[id], L), d]); }
  if (ph.length) {
    doc.addPage(); head(k, T('Photo evidence'), `${T('Job')} ${jobNo(x)}  |  ${x.vehicle.plate}`); let px = 14, py = 40, rowH = 0;
    for (const [n, d] of ph) {
      const [iw, ih] = await imgSize(d), h = Math.min(70, 88 * ih / iw), w = h * iw / ih;
      if (px > 110) { px = 14; py += rowH + 12; rowH = 0; } if (py + h > 275) { doc.addPage(); py = 20; }
      doc.addImage(d, 'JPEG', RX(px, w), py, w, h); font('normal', 8); doc.setTextColor(60); txt(n, px, py + h + 4); rowH = Math.max(rowH, h); px += 94;
    }
  }
  foot(k); return doc.output('blob');
}

export async function buildBlank(type, l = 'en') {
  const k = await setup(l), { doc, T, P, L, ar } = k;
  head(k, T(type === 'major' ? 'Major inspection checklist ({n} points)' : 'Minor inspection checklist ({n} points)', { n: itemsFor(type).length }), T('Plate ________   Odometer ________ km   Technician ________   Date ________'));
  const rows = []; secsFor(type).forEach(sec => { rows.push({ section: P(secName(sec, L)) }); sec.items.filter(i => inType(i, type)).forEach(it => rows.push({ chk: P(itName(it, L)), spec: P(spec(it, L)), rd: '', wear: '', gmr: '', notes: '' })); });
  table(k, {
    startY: 37, styles: { fontSize: 8, cellPadding: 2, minCellHeight: 8 }, headStyles: { fillColor: [14, 17, 22] },
    didDrawCell: d => { if (d.section === 'body' && d.column.dataKey === 'gmr' && !d.row.raw.section) { [ST.ok, ST.mon, ST.rep].forEach((s, i) => { doc.setDrawColor(...s.rgb); doc.setLineWidth(.5); const bx = ar ? d.cell.x + d.cell.width - 6 - i * 6 : d.cell.x + 2 + i * 6; doc.rect(bx, d.cell.y + d.cell.height / 2 - 2, 4, 4); }); } },
  }, [{ key: 'chk', h: P(T('Check')), w: 48 }, { key: 'spec', h: P(T('Spec')), w: 46 }, { key: 'rd', h: P(T('Reading')), w: 22 }, { key: 'wear', h: P(T('Wear %')), w: 16 }, { key: 'gmr', h: P(T('G  M  R')), w: 20 }, { key: 'notes', h: P(T('Notes')) }], rows);
  let y = doc.lastAutoTable.finalY + 8; if (y > 270) { doc.addPage(); y = 20; }
  k.font('normal', 8); doc.setTextColor(80); k.txt(T('Wear % = (new − measured) ÷ (new − limit) × 100. G = good (<50 %), M = monitor (50–79 %), R = replace (80 %+)'), 14, y);
  foot(k); return doc.output('blob');
}

// Share sheet on phones (WhatsApp, email…), Claude download where hosted there, plain download otherwise.
export async function deliver(blob, name, text) {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name, text }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const C = window.claude;
  if (C && C.use) { try { const dl = await C.use('downloads'); if (dl) { await dl.save({ filename: name, data: blob }); return 'saved'; } } catch (e) { if (e && e.code === 'declined') return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return 'saved';
}
