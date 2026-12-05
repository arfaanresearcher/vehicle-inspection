// Manager dashboard: live progress of every inspection, approvals queue, technicians, low stock.
import { DB } from './data.js';
import { esc, summarize, isToday, ago, scoreCol } from './checklist.js';

export function dashHTML(c) {
  const L = Object.values(DB.insp), st = x => c.statusOf(x);
  const prog = L.filter(x => st(x) === 'progress').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const pend = L.filter(x => st(x) === 'pending').sort((a, b) => (a.submittedAt || 0) - (b.submittedAt || 0));
  const apprToday = L.filter(x => ['approved', 'completed'].includes(st(x)) && isToday((DB.appr[x.id] || {}).at)).length;
  const compToday = L.filter(x => st(x) === 'completed' && isToday((DB.appr[x.id] || {}).completedAt)).length;
  const week = L.filter(x => x.status === 'submitted' && x.submittedAt > Date.now() - 7 * 864e5);
  const avg = week.length ? Math.round(week.reduce((t, x) => t + summarize(x).score, 0) / week.length) : '–';
  const low = Object.values(DB.parts).filter(p => p.qty - p.reserved < p.min);
  const techs = {};
  Object.values(DB.profiles).forEach(p => { techs[p.id] = { id: p.id, prog: 0, sub: 0, sc: [], pend: 0 }; });
  L.forEach(x => { const t = techs[x.techId] || (techs[x.techId] = { id: x.techId, prog: 0, sub: 0, sc: [], pend: 0 }); const s = st(x); if (s === 'progress') t.prog++; if (s === 'pending') t.pend++; if (x.submittedAt && isToday(x.submittedAt)) { t.sub++; t.sc.push(summarize(x).score); } });
  const tl = Object.values(techs).filter(t => t.prog || t.sub || t.pend || (DB.profiles[t.id] || {}).role === 'technician');
  const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const K = (v, l, go, alert) => `<button class="kpi ${alert ? 'alert' : ''}" ${go ? `data-go="${go}"` : ''}><b>${v}</b><span>${l}</span></button>`;
  return `<div class="top"><div class="wrap"><p>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${hi}, ${esc(c.me().name.split(' ')[0])}</h1><p>${prog.length} inspections in progress, ${pend.length} waiting for you.</p>
   <div class="start"><button class="big" data-new="minor"><b>Minor check</b><small>${c.count('minor')} points · about 30 min</small></button><button class="big maj" data-new="major"><b>Major check</b><small>${c.count('major')} points · about 90 min</small></button></div></div></div>
  <div class="wrap">
   <div class="kpis">${K(prog.length, 'In progress', 'jobs:progress')}${K(pend.length, 'Awaiting approval', 'jobs:pending', pend.length > 0)}${K(apprToday, 'Approved today', 'jobs:approved')}${K(compToday, 'Completed today', 'jobs:completed')}${K(avg, 'Avg health, 7 days')}${K(low.length, 'Low stock items', 'inv', low.length > 0)}</div>
   <h2 class="sec"><span class="dot"></span> Live now</h2>
   ${prog.length ? `<div class="live">${prog.map((x, i) => `<button class="lc" data-open="${esc(x.id)}" style="animation-delay:${i * 40}ms"><div style="display:flex;justify-content:space-between;gap:8px"><span class="pl">${esc(x.vehicle.plate || 'New vehicle')}</span><b>${x.progress || 0}%</b></div><small>${esc(c.nm(x.techId))} · ${x.type === 'major' ? 'Major' : 'Minor'} · ${esc(x.step || 'Vehicle & owner')}</small><div class="bar"><i data-w="${x.progress || 0}"></i></div><small style="margin-top:6px">Updated ${ago(x.updatedAt)}</small></button>`).join('')}</div>` : '<div class="empty">No inspections in progress right now. They appear here the moment a technician starts one.</div>'}
   <h2 class="sec">Awaiting your approval</h2>
   ${pend.length ? pend.map(c.rowHTML).join('') : '<div class="empty">All caught up.</div>'}
   <h2 class="sec">Technicians today</h2>
   ${tl.length ? `<div class="box scroll" style="padding:4px 14px"><table class="t stack"><thead><tr><th>Technician</th><th class="r">In progress</th><th class="r">Submitted today</th><th class="r">Waiting</th><th class="r">Avg health</th></tr></thead><tbody>${tl.map(t => { const a = t.sc.length ? Math.round(t.sc.reduce((x, y) => x + y, 0) / t.sc.length) : null; return `<tr><td><b>${esc(c.nm(t.id))}</b></td><td class="r">${t.prog}</td><td class="r">${t.sub}</td><td class="r">${t.pend}</td><td class="r" style="color:${a == null ? 'inherit' : scoreCol(a)};font-weight:800">${a ?? '–'}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">No technicians yet. Share the app link; new sign-ups join as technicians.</div>'}
   ${low.length ? `<h2 class="sec">Low stock</h2><div class="box">${low.slice(0, 6).map(p => `<div class="fi"><div class="m"><b>${esc(p.name)}</b><small>${esc(p.sku)} · minimum ${p.min} ${esc(p.unit)}</small></div><b style="color:var(--rep);white-space:nowrap">${+(p.qty - p.reserved).toFixed(2)} ${esc(p.unit)}</b></div>`).join('')}<button class="btn" data-go="inv" style="margin-top:8px">Open inventory</button></div>` : ''}
   <div style="height:30px"></div>
  </div>`;
}
