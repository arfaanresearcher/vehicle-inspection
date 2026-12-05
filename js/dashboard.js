// Manager dashboard: live progress of every inspection, approvals queue, technicians, low stock.
import { DB } from './data.js?v=202612052132';
import { esc, summarize, isToday, ago, scoreCol, stockUnit } from './checklist.js?v=202612052132';
import { t, lang } from './i18n.js?v=202612052132';

export function dashHTML(c) {
  const L = Object.values(DB.insp), st = x => c.statusOf(x);
  const prog = L.filter(x => st(x) === 'progress').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const pend = L.filter(x => st(x) === 'pending').sort((a, b) => (a.submittedAt || 0) - (b.submittedAt || 0));
  const apprToday = L.filter(x => ['approved', 'completed'].includes(st(x)) && isToday((DB.appr[x.id] || {}).at)).length;
  const compToday = L.filter(x => st(x) === 'completed' && isToday((DB.appr[x.id] || {}).completedAt)).length;
  const week = L.filter(x => x.status === 'submitted' && x.submittedAt > Date.now() - 7 * 864e5);
  const avg = week.length ? Math.round(week.reduce((s, x) => s + summarize(x).score, 0) / week.length) : '–';
  const low = Object.values(DB.parts).filter(p => p.qty - p.reserved < p.min);
  const techs = {};
  Object.values(DB.profiles).forEach(p => { techs[p.id] = { id: p.id, prog: 0, sub: 0, sc: [], pend: 0 }; });
  L.forEach(x => { const tc = techs[x.techId] || (techs[x.techId] = { id: x.techId, prog: 0, sub: 0, sc: [], pend: 0 }); const s = st(x); if (s === 'progress') tc.prog++; if (s === 'pending') tc.pend++; if (x.submittedAt && isToday(x.submittedAt)) { tc.sub++; tc.sc.push(summarize(x).score); } });
  const tl = Object.values(techs).filter(tc => tc.prog || tc.sub || tc.pend || (DB.profiles[tc.id] || {}).role === 'technician');
  const h = new Date().getHours(), hi = t(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  const K = (v, l, go, alert) => `<button class="kpi ${alert ? 'alert' : ''}" ${go ? `data-go="${go}"` : ''}><b>${v}</b><span>${t(l)}</span></button>`;
  return `<div class="top"><div class="wrap"><p>${c.today()}</p><h1>${hi}${lang() === 'ar' ? '،' : ','} ${esc(c.me().name.split(' ')[0])}</h1><p>${t('{a} inspections in progress, {b} waiting for you.', { a: prog.length, b: pend.length })}</p>${c.startBtns()}</div></div>
  <div class="wrap">
   <div class="kpis">${K(prog.length, 'In progress', 'jobs:progress')}${K(pend.length, 'Awaiting approval', 'jobs:pending', pend.length > 0)}${K(apprToday, 'Approved today', 'jobs:approved')}${K(compToday, 'Completed today', 'jobs:completed')}${K(avg, 'Avg health, 7 days')}${K(low.length, 'Low stock items', 'inv', low.length > 0)}</div>
   <h2 class="sec"><span class="dot"></span> ${t('Live now')}</h2>
   ${prog.length ? `<div class="live">${prog.map((x, i) => `<button class="lc" data-open="${esc(x.id)}" style="animation-delay:${i * 40}ms"><div style="display:flex;justify-content:space-between;gap:8px"><span class="pl" dir="ltr">${esc(x.vehicle.plate || t('New vehicle'))}</span><b>${x.progress || 0}%</b></div><small>${esc(c.nm(x.techId))} · ${c.typeL(x.type)} · ${esc(x.step || t('Vehicle & owner'))}</small><div class="bar"><i data-w="${x.progress || 0}"></i></div><small style="margin-top:6px">${t('Updated {ago}', { ago: ago(x.updatedAt) })}</small></button>`).join('')}</div>` : `<div class="empty">${t('No inspections in progress right now. They appear here the moment a technician starts one.')}</div>`}
   <h2 class="sec">${t('Awaiting your approval')}</h2>
   ${pend.length ? pend.map(c.rowHTML).join('') : `<div class="empty">${t('All caught up.')}</div>`}
   <h2 class="sec">${t('Technicians today')}</h2>
   ${tl.length ? `<div class="box scroll" style="padding:4px 14px"><table class="t stack"><thead><tr><th>${t('Technician')}</th><th class="r">${t('In progress')}</th><th class="r">${t('Submitted today')}</th><th class="r">${t('Waiting')}</th><th class="r">${t('Avg health')}</th></tr></thead><tbody>${tl.map(tc => { const a = tc.sc.length ? Math.round(tc.sc.reduce((x, y) => x + y, 0) / tc.sc.length) : null; return `<tr><td><b>${esc(c.nm(tc.id))}</b></td><td class="r">${tc.prog}</td><td class="r">${tc.sub}</td><td class="r">${tc.pend}</td><td class="r" style="color:${a == null ? 'inherit' : scoreCol(a)};font-weight:800">${a ?? '–'}</td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${t('No technicians yet. Share the app link; new sign-ups join as technicians.')}</div>`}
   <h2 class="sec">${c.icon('inv', 22)} ${t('Inventory')}</h2>
   <div class="box">${low.length ? low.slice(0, 6).map(p => `<div class="fi"><div class="m"><b>${esc(p.name)}</b><small>${esc(p.sku)} · ${t('minimum {n} {u}', { n: p.min, u: esc(stockUnit(p.unit)) })}</small></div><b style="color:var(--rep);white-space:nowrap">${+(p.qty - p.reserved).toFixed(2)} ${esc(stockUnit(p.unit))}</b></div>`).join('') : `<p class="note-s" style="margin:0 0 6px">${t('All items are above their minimum stock.')}</p>`}<button class="btn" data-go="inv" style="margin-top:8px">${c.icon('inv', 20)} ${t('Open inventory')}</button></div>
   <div style="height:30px"></div>
  </div>`;
}
