// PDF reports (jsPDF + autotable, loaded globally) and delivery (share sheet / download).
import { SECTIONS, ST, spec, reading, action, summarize, scoreRgb, itemsFor, secsFor, inType, fmt, when, jobNo, BY } from './checklist.js';
import { DB, getPhoto } from './data.js';
import { BRAND } from './config.js';

const pt = s => String(s ?? '').replace(/[−–—]/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/[“”]/g, '"').replace(/[^\x00-\xFF]/g, '');
const imgSize = d => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r([4, 3]); i.src = d; });

function head(doc, title, sub) {
  const W = 210; doc.setFillColor(14, 17, 22); doc.rect(0, 0, W, 30, 'F'); doc.setFillColor(10, 92, 255); doc.rect(0, 30, W, 1.6, 'F');
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(pt(DB.settings.workshop || BRAND.name), 14, 13);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(pt(title), 14, 20); doc.setTextColor(185, 194, 205); doc.text(pt(sub), 14, 25.5);
}
function foot(doc) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(pt(`${DB.settings.workshop}${DB.settings.phone ? '  |  ' + DB.settings.phone : ''}  |  Powered by ${BRAND.name}`), 14, 290); doc.text(`Page ${i} of ${n}`, 196, 290, { align: 'right' }); }
}

export async function buildReport(x, nameOf) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const s = summarize(x), a = DB.appr[x.id] || {}, odo = +x.vehicle.odo, est = a.est || {}, cur = DB.settings.cur;
  const partOf = Object.fromEntries((a.parts || []).map(l => [l.item_id, l]));
  head(doc, `${x.type === 'major' ? 'Major' : 'Minor'} vehicle inspection report`, `Job ${jobNo(x)}  |  Inspected ${when(x.submittedAt)}  |  Approved ${when(a.at)}`);
  doc.setFillColor(0, 160, 90); doc.roundedRect(158, 9, 38, 12, 2, 2, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('APPROVED', 177, 16.8, { align: 'center' });
  doc.autoTable({
    startY: 37, theme: 'plain', styles: { fontSize: 9, cellPadding: 1.3, textColor: 30 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 26 }, 2: { fontStyle: 'bold', cellWidth: 26 } },
    body: [['Vehicle', [x.vehicle.year, x.vehicle.make, x.vehicle.model].filter(Boolean).join(' ') || '-', 'Owner', x.owner.name], ['Plate', x.vehicle.plate, 'Mobile', x.owner.phone], ['VIN', x.vehicle.vin || '-', 'Email', x.owner.email || '-'], ['Odometer', fmt(odo) + ' km', 'Fuel', x.vehicle.fuel], ['Technician', nameOf(x.techId), 'Approved by', nameOf(a.by)]].map(r => r.map(pt)),
  });
  let y = doc.lastAutoTable.finalY + 5; const c = scoreRgb(s.score);
  doc.setDrawColor(225); doc.setLineWidth(.3); doc.roundedRect(14, y, 182, 32, 3, 3);
  doc.setDrawColor(...c); doc.setLineWidth(2.6); doc.circle(31, y + 16, 11); doc.setTextColor(...c); doc.setFontSize(18); doc.text(String(s.score), 31, y + 18, { align: 'center' }); doc.setFontSize(7); doc.setTextColor(100); doc.text('HEALTH', 31, y + 23, { align: 'center' });
  [[`${s.rep.length}`, 'Replace now', ST.rep.rgb], [`${s.mon.length}`, 'Monitor', ST.mon.rgb], [`${s.ok}`, 'Good', ST.ok.rgb]].forEach(([n, l, col], i) => { const bx = 50 + i * 36; doc.setFillColor(...col); doc.roundedRect(bx, y + 6, 32, 20, 2, 2, 'F'); doc.setTextColor(255); doc.setFontSize(15); doc.setFont('helvetica', 'bold'); doc.text(n, bx + 4, y + 15); doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.text(l, bx + 4, y + 22); });
  const tot = Object.values(est).reduce((t, v) => t + (+v || 0), 0);
  doc.setTextColor(30); doc.setFontSize(8); doc.text('Estimated total', 190, y + 12, { align: 'right' }); doc.setFontSize(14); doc.setFont('helvetica', 'bold'); doc.text(pt(tot ? `${cur} ${fmt(tot, 2)}` : '-'), 190, y + 20, { align: 'right' }); doc.setFont('helvetica', 'normal');
  y += 38;
  const body = [];
  SECTIONS.forEach(sec => {
    const rs = s.rows.filter(r => r.it.sec === sec.id); if (!rs.length) return;
    body.push([{ content: sec.n, colSpan: 7, styles: { fillColor: [236, 239, 243], fontStyle: 'bold', textColor: 20 } }]);
    rs.forEach(r => {
      const e = r.e || { st: 'na', w: null }, pl = partOf[r.it.id], part = pl && DB.parts[pl.part_id];
      body.push([pt(r.it.n + (r.val && r.val.note ? `\nNote: ${r.val.note}` : '')), pt(spec(r.it)), pt(reading(r.it, r.val, odo)), e.w == null ? '-' : (r.it.k === 'r' ? (e.w === 0 ? 'In spec' : 'Out') : Math.round(e.w) + '%'), ST[e.st].t, pt(action(r.it, r.e) + (part ? `\n${part.name} x ${pl.qty}` : '')), est[r.it.id] ? fmt(est[r.it.id], 2) : '']);
    });
  });
  doc.autoTable({
    startY: y, head: [['Check', 'Spec', 'Reading', 'Wear', 'Status', 'Action', `Est. ${pt(cur)}`]], body, styles: { fontSize: 7.4, cellPadding: 1.6, valign: 'middle' }, headStyles: { fillColor: [14, 17, 22], textColor: 255 },
    columnStyles: { 0: { cellWidth: 40 }, 1: { cellWidth: 34 }, 3: { cellWidth: 14, halign: 'right' }, 4: { cellWidth: 16, fontStyle: 'bold' }, 6: { cellWidth: 16, halign: 'right' } }, margin: { left: 14, right: 14, bottom: 16 },
    didParseCell: d => { if (d.section === 'body' && d.column.index === 4) { const k = Object.keys(ST).find(k => ST[k].t === d.cell.raw); if (k) d.cell.styles.textColor = ST[k].rgb; } if (d.section === 'body' && d.column.index === 3) d.cell.styles.cellPadding = { top: 1.6, bottom: 3, left: 1.6, right: 1.6 }; },
    didDrawCell: d => { if (d.section !== 'body' || d.column.index !== 3) return; const v = parseFloat(d.cell.raw); if (!isFinite(v)) return; const k = v >= 80 ? 'rep' : v >= 50 ? 'mon' : 'ok', w = d.cell.width - 3; doc.setFillColor(225, 228, 233); doc.rect(d.cell.x + 1.5, d.cell.y + d.cell.height - 2, w, 1, 'F'); doc.setFillColor(...ST[k].rgb); doc.rect(d.cell.x + 1.5, d.cell.y + d.cell.height - 2, w * v / 100, 1, 'F'); },
  });
  y = doc.lastAutoTable.finalY + 6;
  [x.notes && ['Technician notes', x.notes], a.comment && ['Workshop note', a.comment]].filter(Boolean).forEach(([h, t]) => {
    if (y > 260) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(20); doc.text(h, 14, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    const ls = doc.splitTextToSize(pt(t), 182); doc.text(ls, 14, y + 5); y += 8 + ls.length * 4.2;
  });
  const ph = []; for (const id of x.photoIds || []) { const d = await getPhoto(x.id + '__' + id); if (d && BY[id]) ph.push([BY[id].n, d]); }
  if (ph.length) {
    doc.addPage(); head(doc, 'Photo evidence', `Job ${jobNo(x)}  |  ${pt(x.vehicle.plate)}`); let px = 14, py = 40, rowH = 0;
    for (const [n, d] of ph) { const [iw, ih] = await imgSize(d), w0 = 88, h = Math.min(70, w0 * ih / iw), w = h * iw / ih; if (px > 110) { px = 14; py += rowH + 12; rowH = 0; } if (py + h > 275) { doc.addPage(); py = 20; } doc.addImage(d, 'JPEG', px, py, w, h); doc.setFontSize(8); doc.setTextColor(60); doc.text(pt(n), px, py + h + 4); rowH = Math.max(rowH, h); px += 94; }
  }
  foot(doc); return doc.output('blob');
}

export function buildBlank(type) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' });
  head(doc, `${type === 'major' ? 'Major' : 'Minor'} inspection checklist (${itemsFor(type).length} points)`, 'Plate ________   Odometer ________ km   Technician ________   Date ________');
  const body = []; secsFor(type).forEach(sec => { body.push([{ content: sec.n, colSpan: 6, styles: { fillColor: [236, 239, 243], fontStyle: 'bold' } }]); sec.items.filter(i => inType(i, type)).forEach(it => body.push([pt(it.n), pt(spec(it)), '', '', '', ''])); });
  doc.autoTable({
    startY: 37, head: [['Check', 'Spec', 'Reading', 'Wear %', 'G  M  R', 'Notes']], body, styles: { fontSize: 8, cellPadding: 2, minCellHeight: 8 }, headStyles: { fillColor: [14, 17, 22] }, columnStyles: { 0: { cellWidth: 48 }, 1: { cellWidth: 46 }, 2: { cellWidth: 22 }, 3: { cellWidth: 16 }, 4: { cellWidth: 20 } },
    didDrawCell: d => { if (d.section === 'body' && d.column.index === 4 && d.row.raw.length === 6) { [ST.ok, ST.mon, ST.rep].forEach((s, i) => { doc.setDrawColor(...s.rgb); doc.setLineWidth(.5); doc.rect(d.cell.x + 2 + i * 6, d.cell.y + d.cell.height / 2 - 2, 4, 4); }); } },
  });
  let y = doc.lastAutoTable.finalY + 8; if (y > 270) { doc.addPage(); y = 20; }
  doc.setFontSize(8); doc.setTextColor(80); doc.text('Wear % = (new - measured) / (new - limit) x 100.  G = good (<50 %)  M = monitor (50-79 %)  R = replace (80 %+)', 14, y);
  foot(doc); return doc.output('blob');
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
