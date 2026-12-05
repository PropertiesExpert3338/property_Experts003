/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Branded emails for reminders, the weekly digest and quotations. Tables and inline styles only, as email clients need.
const C = { green: '#0f4a38', greenDark: '#0b3a2c', tint: '#e8f0ea', gold: '#c9a227', ink: '#14231c', muted: '#5f6f66', line: '#dfe5e0', page: '#f1f0ea' };
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const company = () => process.env.COMPANY_NAME || 'propertiesExperts';
const siteUrl = () => (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const dateLong = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
const time12 = (hhmm) => { if (!hhmm) return ''; const [h, m] = String(hhmm).split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

const shell = ({ title, intro, body, cta }) => `<!doctype html><html><body style="margin:0;padding:0;background:${C.page}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;overflow:hidden">
<tr><td style="background:${C.green};padding:18px 24px;font:600 20px/26px ${SERIF};color:#ffffff">${esc(company())}</td></tr>
<tr><td style="padding:24px 24px 8px;font:600 22px/30px ${SERIF};color:${C.greenDark}">${esc(title)}</td></tr>
${intro ? `<tr><td style="padding:0 24px 12px;font:14px/22px ${SANS};color:${C.ink}">${intro}</td></tr>` : ''}
<tr><td style="padding:4px 24px 20px;font:14px/22px ${SANS};color:${C.ink}">${body}</td></tr>
${cta ? `<tr><td style="padding:0 24px 24px"><a href="${esc(cta.url)}" style="display:inline-block;background:${C.green};color:#ffffff;text-decoration:none;font:600 14px/20px ${SANS};padding:11px 20px;border-radius:8px">${esc(cta.label)}</a></td></tr>` : ''}
<tr><td style="background:${C.tint};padding:14px 24px;font:12px/18px ${SANS};color:${C.muted}">Sent by ${esc(company())}. This is an automated message.</td></tr>
</table></td></tr></table></body></html>`;

const th = (t, right) => `<td style="padding:8px 10px;border-bottom:2px solid ${C.line};font:600 12px/16px ${SANS};color:${C.muted};text-align:${right ? 'right' : 'left'}">${esc(t)}</td>`;
const td = (t, right) => `<td style="padding:9px 10px;border-bottom:1px solid ${C.line};font:14px/20px ${SANS};color:${C.ink};text-align:${right ? 'right' : 'left'}">${t}</td>`;
const table = (head, rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${head.map((h, i) => th(h, h.right)).join('')}</tr>${rows.join('')}</table>`;
const kv = (label, value) => `<tr><td style="padding:7px 0;border-top:1px solid ${C.line};font:13px/20px ${SANS};color:${C.muted};width:36%">${esc(label)}</td><td style="padding:7px 0 7px 8px;border-top:1px solid ${C.line};font:14px/20px ${SANS};color:${C.ink}">${value}</td></tr>`;

/* ---- follow-ups due (to staff) ---- */
function followUps({ name, items, today }) {
  const days = (iso) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86400000);
  const overdue = items.filter((i) => days(i.follow_up) > 0).length;
  const subject = `${items.length} follow-up${items.length > 1 ? 's' : ''} to do${overdue ? ` (${overdue} overdue)` : ' today'}`;
  const rows = items.map((i) => {
    const d = days(i.follow_up);
    const when = d > 0 ? `<span style="color:#a65d57;font-weight:600">${d} day${d > 1 ? 's' : ''} overdue</span>` : 'Today';
    return `<tr>${td(`<b>${esc(i.name)}</b>${i.phone ? `<br><a href="tel:${esc(i.phone)}" style="color:${C.green}">${esc(i.phone)}</a>` : ''}`)}${td(esc(i.stage))}${td(when)}${td(esc(String(i.details || '').slice(0, 90)))}</tr>`;
  });
  const html = shell({ title: 'Your follow-ups', intro: `Hi ${esc(name)}, these customers are waiting for a follow-up from you.`, body: table(['Customer', 'Stage', 'Due', 'Last note'], rows), cta: siteUrl() ? { label: 'Open the CRM', url: `${siteUrl()}/admin/crm/customers` } : null });
  const text = `Hi ${name},\n\nFollow-ups to do:\n${items.map((i) => `- ${i.name}${i.phone ? ` (${i.phone})` : ''}: ${days(i.follow_up) > 0 ? `${days(i.follow_up)} day(s) overdue` : 'today'}`).join('\n')}\n`;
  return { subject, html, text };
}

/* ---- visit reminder (to the customer) ---- */
function visitReminder({ customerName, visit, staff }) {
  const when = `${dateLong(visit.visit_date)} at ${time12(visit.visit_time)}`;
  const body = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${kv('When', `<b>${esc(when)}</b>`)}${visit.property_title ? kv('Property', esc(visit.property_title)) : ''}${kv('Meeting point', esc(visit.site_location))}${staff ? kv('Your contact', `${esc(staff.name)}${staff.phone ? ` · <a href="tel:${esc(staff.phone)}" style="color:${C.green}">${esc(staff.phone)}</a>` : ''}`) : ''}</table><p style="margin:14px 0 0">If you need to change the time, just reply to this email${staff?.phone ? ' or call us' : ''}.</p>`;
  return {
    subject: `Reminder: your site visit tomorrow at ${time12(visit.visit_time)}`,
    html: shell({ title: 'Your site visit is tomorrow', intro: `Hello ${esc(customerName)}, a friendly reminder about your visit.`, body }),
    text: `Hello ${customerName},\n\nReminder: your site visit is tomorrow, ${when}.\n${visit.property_title ? `Property: ${visit.property_title}\n` : ''}Meeting point: ${visit.site_location}\n${staff ? `Contact: ${staff.name}${staff.phone ? ` ${staff.phone}` : ''}\n` : ''}`,
  };
}

/* ---- weekly digest (to administrators) ---- */
function weeklyDigest({ name, s, team, from, to }) {
  const stat = (label, value) => `<td align="center" style="padding:12px 6px;border:1px solid ${C.line};border-radius:8px"><div style="font:600 22px/28px ${SERIF};color:${C.greenDark}">${value}</div><div style="font:12px/16px ${SANS};color:${C.muted}">${esc(label)}</div></td>`;
  const grid = (cells) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="6"><tr>${cells.join('')}</tr></table>`;
  const body = `${grid([stat('New enquiries', s.enquiries), stat('New prospects', s.prospects), stat('Converted', s.converted)])}
${grid([stat('Visits done', s.visits_done), stat('Quotes made', s.quotes), stat('Deals won', s.deals_won)])}
${grid([stat('Value won', inr(s.won_value)), stat('Open pipeline', inr(s.pipeline_value)), stat('Overdue follow-ups', s.overdue)])}
${team.length ? `<p style="margin:16px 0 6px;font-weight:600">Team this week</p>${table(['Staff', { toString: () => 'Converted', right: true }, { toString: () => 'Deals', right: true }, { toString: () => 'Value', right: true }], team.map((t) => `<tr>${td(esc(t.name))}${td(t.converted, true)}${td(t.deals_won, true)}${td(inr(t.won_value), true)}</tr>`))}` : ''}`;
  return {
    subject: `Weekly summary: ${s.enquiries} enquiries, ${s.converted} converted, ${inr(s.won_value)} won`,
    html: shell({ title: 'Your week in review', intro: `Hi ${esc(name)}, here is how the business did from ${esc(from)} to ${esc(to)}.`, body, cta: siteUrl() ? { label: 'Open the dashboard', url: `${siteUrl()}/admin` } : null }),
    text: `Weekly summary ${from} to ${to}\nEnquiries ${s.enquiries}, prospects ${s.prospects}, converted ${s.converted}\nVisits done ${s.visits_done}, quotes ${s.quotes}, deals won ${s.deals_won} (${inr(s.won_value)})\nOpen pipeline ${inr(s.pipeline_value)}, overdue follow-ups ${s.overdue}\n`,
  };
}

/* ---- quotation (to the customer) ---- */
function quoteEmail({ customerName, quote, senderName, note }) {
  const body = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${kv('Property', esc(quote.property_title))}${kv('Quotation', `#${quote.version}`)}${kv('Final quoted price', `<b>${esc(inr(quote.final_quoted))}</b>`)}</table>${note ? `<p style="margin:14px 0 0;white-space:pre-wrap">${esc(note)}</p>` : ''}<p style="margin:14px 0 0">The full quotation is attached as a PDF. Reply to this email with any questions${senderName ? `, ${esc(senderName)} will be glad to help` : ''}.</p>`;
  return {
    subject: `Quotation for ${quote.property_title}`,
    html: shell({ title: 'Your quotation', intro: `Hello ${esc(customerName)}, thank you for your interest.`, body }),
    text: `Hello ${customerName},\n\nPlease find your quotation for ${quote.property_title} attached.\nFinal quoted price: ${inr(quote.final_quoted)}\n${note ? `\n${note}\n` : ''}`,
  };
}

module.exports = { followUps, visitReminder, weeklyDigest, quoteEmail, inr, company };
