// Admin page: approvals, people and roles, workshop settings, data export, system information.
import * as data from './data.js?v=202612081214';
import { DB } from './data.js?v=202612081214';
import { esc, when, ago, summarize, jobNo, itName, stockUnit } from './checklist.js?v=202612081214';
import { t } from './i18n.js?v=202612081214';

let C, tab = 'approvals';
export const init = c => { C = c; };
const roleL = r => t(r === 'admin' ? 'Admin' : r === 'manager' ? 'Manager' : 'Technician');
const statusL = s => t({ active: 'Active', pending: 'Pending', rejected: 'Rejected', disabled: 'Disabled' }[s] || s);
const detail = p => [p.phone && `<span dir="ltr">${esc(p.phone)}</span>`, p.empId && esc(p.empId), p.specialty && esc(t(p.specialty)), p.branch && esc(p.branch)].filter(Boolean).join(' · ');

// People this viewer may approve: admins approve everyone, managers approve technicians.
export const pendingFor = () => Object.values(DB.profiles).filter(p => p.status === 'pending' && (C.isAdmin() || p.role === 'technician'));

export function pendingCard(p, canPickRole) {
  return `<div class="pcard"><div class="m"><b>${esc(p.name)}</b><small dir="ltr" style="text-align:start">${esc(p.email)}</small><small>${detail(p)}</small><small>${t('Registered {ago} as {role}', { ago: ago(p.requestedAt), role: roleL(p.role) })}</small></div>
   <div class="acts">${canPickRole ? `<select data-arole="${esc(p.id)}" aria-label="${t('Role')}"><option value="technician" ${p.role === 'technician' ? 'selected' : ''}>${t('Technician')}</option><option value="manager" ${p.role === 'manager' ? 'selected' : ''}>${t('Manager')}</option><option value="admin">${t('Admin')}</option></select>` : ''}<button class="btn okb" data-ad="approve" data-id="${esc(p.id)}">${t('Approve')}</button><button class="btn danger" data-ad="reject" data-id="${esc(p.id)}">${t('Reject')}</button></div></div>`;
}

export function adminHTML() {
  const ppl = Object.values(DB.profiles), pend = pendingFor();
  const act = ppl.filter(p => p.status === 'active');
  const L = Object.values(DB.insp), month = L.filter(x => x.submittedAt && new Date(x.submittedAt).getMonth() === new Date().getMonth() && new Date(x.submittedAt).getFullYear() === new Date().getFullYear());
  const tabs = [['approvals', `${t('Approvals')}${pend.length ? ` (${pend.length})` : ''}`], ['people', t('People & roles')], ['workshop', t('Workshop')], ['data', t('Data & system')]];
  const K = (v, l, alert) => `<div class="kpi ${alert ? 'alert' : ''}"><b>${v}</b><span>${t(l)}</span></div>`;
  let body = '';
  if (tab === 'approvals') body = pend.length ? pend.map(p => pendingCard(p, true)).join('') : `<div class="empty">${t('No registrations waiting. New technicians and managers appear here after they register.')}</div>`;
  else if (tab === 'people') {
    const order = { admin: 0, manager: 1, technician: 2 };
    body = `<div class="box scroll" style="padding:4px 14px"><table class="t stack"><thead><tr><th>${t('Name')}</th><th>${t('Details')}</th><th>${t('Role')}</th><th>${t('Status')}</th></tr></thead><tbody>${ppl.filter(p => p.status !== 'pending').sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name)).map(p => {
      const self = p.id === C.me().id;
      return `<tr><td><b>${esc(p.name)}</b><br><small dir="ltr" class="note-s">${esc(p.email)}</small></td><td><small>${detail(p) || '–'}</small></td>
      <td>${self ? roleL(p.role) : `<select data-arole-set="${esc(p.id)}"><option value="technician" ${p.role === 'technician' ? 'selected' : ''}>${t('Technician')}</option><option value="manager" ${p.role === 'manager' ? 'selected' : ''}>${t('Manager')}</option><option value="admin" ${p.role === 'admin' ? 'selected' : ''}>${t('Admin')}</option></select>`}</td>
      <td>${self ? statusL(p.status) : `<select data-astatus="${esc(p.id)}"><option value="active" ${p.status === 'active' ? 'selected' : ''}>${t('Active')}</option><option value="disabled" ${p.status === 'disabled' ? 'selected' : ''}>${t('Disabled')}</option><option value="rejected" ${p.status === 'rejected' ? 'selected' : ''}>${t('Rejected')}</option></select>`}</td></tr>`;
    }).join('')}</tbody></table></div>
    <div class="box"><h3>${t('Adding people')}</h3><p class="note-s" style="margin-top:0">${t('Send this link. People choose Technician or Manager when they register, and appear under Approvals.')}</p><b dir="ltr" style="word-break:break-all">${esc(location.origin + location.pathname.replace(/[^/]*$/, '') + 'app.html')}</b><div style="margin-top:10px"><button class="btn" data-a="copylink">${t('Copy link')}</button></div></div>`;
  }
  else if (tab === 'workshop') body = `<div class="box"><h3>${t('Workshop details on reports')}</h3><div class="g2"><label class="fld"><span>${t('Workshop name')}</span><input data-set="workshop" value="${esc(DB.settings.workshop)}"></label><label class="fld"><span>${t('Workshop phone')}</span><input data-set="phone" value="${esc(DB.settings.phone)}" inputmode="tel" dir="ltr"></label><label class="fld"><span>${t('Currency')}</span><input data-set="cur" value="${esc(DB.settings.cur)}" maxlength="4" dir="ltr"></label></div><button class="btn pri" data-a="saveset">${t('Save')}</button></div>`;
  else body = `<div class="box"><h3>${t('Export data (CSV for Excel)')}</h3><div class="acts"><button class="btn" data-ad="csv" data-k="insp">${t('Inspections')}</button><button class="btn" data-ad="csv" data-k="parts">${t('Inventory')}</button><button class="btn" data-ad="csv" data-k="users">${t('People')}</button></div></div>
    <div class="box"><h3>${t('System')}</h3><div class="kv"><span>${t('Mode')}</span><b>${data.isDemo() ? t('Demo (this browser only)') : 'Firebase · fahas-pro'}</b><span>${t('Database location')}</span><b>me-central1 (Doha)</b><span>${t('Website')}</span><b dir="ltr" style="text-align:start">${esc(location.host)}</b><span>${t('Inspections')}</span><b>${L.length}</b><span>${t('Stock items')}</span><b>${Object.keys(DB.parts).length}</b></div>
    <div class="acts" style="margin-top:12px"><a class="btn" href="https://console.firebase.google.com/project/fahas-pro/overview" target="_blank" rel="noopener">${t('Firebase console')}</a><a class="btn" href="https://github.com/arfaanresearcher/vehicle-inspection" target="_blank" rel="noopener">${t('Code on GitHub')}</a></div></div>`;
  return `<div class="top"><div class="wrap"><p>${esc(DB.settings.workshop || '')}</p><h1>${t('Admin')}</h1><p>${t('Approve people, set roles and keep the workshop details right.')}</p></div></div>
  <div class="wrap"><div class="kpis">${K(pend.length, 'Waiting for approval', pend.length > 0)}${K(act.filter(p => p.role === 'technician').length, 'Active technicians')}${K(act.filter(p => p.role !== 'technician').length, 'Managers & admins')}${K(month.length, 'Inspections this month')}${K(L.filter(x => C.statusOf(x) === 'pending').length, 'Jobs awaiting approval')}${K(Object.values(DB.parts).filter(p => p.qty - p.reserved < p.min).length, 'Low stock items')}</div>
  <div class="tabs">${tabs.map(([k, l]) => `<button data-ad="tab" data-k="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}<div style="height:30px"></div></div>`;
}

const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function download(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\n'), blob = new Blob([csv], { type: 'text/csv' });
  const Cl = window.claude;
  const fallback = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
  if (Cl && Cl.use) Cl.use('downloads').then(dl => dl ? dl.save({ filename: name, data: blob }) : fallback()).catch(fallback); else fallback();
}
function exportCsv(k) {
  if (k === 'insp') download('fahas-inspections.csv', [['Job', 'Plate', 'Vehicle', 'Type', 'Owner', 'Mobile', 'Technician', 'Status', 'Health score', 'Replace', 'Monitor', 'Submitted'],
    ...Object.values(DB.insp).map(x => { const s = summarize(x); return [jobNo(x), x.vehicle.plate, [x.vehicle.year, x.vehicle.make, x.vehicle.model].filter(Boolean).join(' '), x.type, x.owner.name, x.owner.phone, C.nm(x.techId), C.statusOf(x), s.score, s.rep.map(r => itName(r.it, 'en')).join('; '), s.mon.map(r => itName(r.it, 'en')).join('; '), x.submittedAt ? new Date(x.submittedAt).toISOString() : '']; })]);
  else if (k === 'parts') download('fahas-inventory.csv', [['Name', 'SKU', 'Category', 'Unit', 'On hand', 'Reserved', 'Available', 'Minimum', 'Cost', 'Price', 'Supplier', 'Location'],
    ...Object.values(DB.parts).map(p => [p.name, p.sku, p.category, p.unit, p.qty, p.reserved, p.qty - p.reserved, p.min, p.cost, p.price, (DB.suppliers[p.supplierId] || {}).name || '', p.location])]);
  else download('fahas-people.csv', [['Name', 'Email', 'Role', 'Status', 'Mobile', 'Employee ID', 'Specialty', 'Branch'], ...Object.values(DB.profiles).map(p => [p.name, p.email, p.role, p.status, p.phone, p.empId, p.specialty, p.branch])]);
  C.toast(t('Export ready'));
}

export async function click(el, d) {
  if (!d.ad) return false;
  try {
    if (d.ad === 'tab') { tab = d.k; C.render(); return true; }
    if (d.ad === 'csv') { exportCsv(d.k); return true; }
    if (d.ad === 'approve') {
      const sel = document.querySelector(`[data-arole="${CSS.escape(d.id)}"]`), patch = { status: 'active' };
      if (sel && C.isAdmin()) patch.role = sel.value;
      el.disabled = true; await data.updateUser(d.id, patch); C.toast(t('Approved')); C.render(); return true;
    }
    if (d.ad === 'reject') { el.disabled = true; await data.updateUser(d.id, { status: 'rejected' }); C.toast(t('Registration rejected')); C.render(); return true; }
  } catch (e) { el.disabled = false; C.toast(e.message || t('Could not save')); return true; }
  return false;
}
export async function change(el) {
  try {
    if (el.dataset.aroleSet) { await data.updateUser(el.dataset.aroleSet, { role: el.value }); C.toast(t('Role updated')); return true; }
    if (el.dataset.astatus) { await data.updateUser(el.dataset.astatus, { status: el.value }); C.toast(t('Status updated')); return true; }
  } catch (e) { C.toast(e.message || t('Could not save')); C.render(); return true; }
  return false;
}
