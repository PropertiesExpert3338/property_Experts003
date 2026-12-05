/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Builds the "New Property Enquiry" email (subject, HTML and plain text).
// Email clients ignore most modern CSS, so the layout uses tables and inline styles only.

const C = {
  green: '#0f4a38', greenDark: '#0b3a2c', tint: '#e8f0ea', pill: '#dcebe0',
  gold: '#c9a227', ink: '#14231c', muted: '#5f6f66', line: '#dfe5e0', page: '#f1f0ea', paper: '#fbfaf6',
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();
const NA = 'NA';

const pill = (inner) => `<span style="display:inline-block;background:${C.pill};color:${C.greenDark};font-size:13px;font-weight:600;padding:4px 11px;border-radius:999px;word-break:break-word">${inner}</span>`;
const row = (label, valueHtml) => `<tr>
  <td valign="top" style="padding:11px 0;border-top:1px solid ${C.line};font:13px/20px ${SANS};color:${C.muted};width:27%">${esc(label)}</td>
  <td valign="top" style="padding:8px 0 8px 8px;border-top:1px solid ${C.line};font:14px/22px ${SANS};color:${C.ink}">${valueHtml}</td>
</tr>`;
const cardHead = (title) => `<tr><td style="background:${C.tint};padding:14px 20px;font:600 17px/24px ${SERIF};color:${C.greenDark};border-bottom:1px solid ${C.line}">${esc(title)}</td></tr>`;
const card = (title, body) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;overflow:hidden">${cardHead(title)}<tr><td style="padding:6px 20px 14px">${body}</td></tr></table>`;

function build(e, { link = '', when = '' } = {}) {
  const isContact = e.source === 'contact';
  const p = e.property || null;
  const phoneDigits = String(e.phone || '').replace(/\D/g, '');
  const propLocation = p ? [p.city, p.state].filter(Boolean).join(', ') : '';
  const image = p && /^https?:\/\//i.test(p.image_url || '') ? p.image_url : '';
  const title = isContact ? 'New Contact Message' : 'New Property Enquiry';
  const eyebrow = isContact ? 'Contact message' : 'Property enquiry';

  const enquirerRows = [
    row('Name', `<b style="font-size:15px">${esc(e.name)}</b>`),
    row('Email', e.email ? pill(`<a href="mailto:${esc(e.email)}" style="color:${C.greenDark};text-decoration:none">${esc(e.email)}</a>`) : esc(NA)),
    row('Phone', e.phone ? pill(`<a href="tel:${phoneDigits.length === 10 ? '+91' : ''}${esc(phoneDigits)}" style="color:${C.greenDark};text-decoration:none">${esc(e.phone)}</a>`) : esc(NA)),
    row('Location', e.location ? `<b>${esc(e.location)}</b>` : `<span style="color:${C.muted}">${NA}</span>`),
    row('Enquiry received', `<b>${esc(when)}</b>`),
  ].join('');
  const enquirerCard = card('Enquirer Information', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${enquirerRows}</table>`);

  const propertyBody = p ? `
    ${image ? `<img src="${esc(image)}" alt="${esc(p.title)}" width="100%" style="display:block;width:100%;max-width:100%;height:auto;max-height:190px;object-fit:cover;border-radius:8px;margin:8px 0 14px">` : '<div style="height:8px"></div>'}
    <div style="font:600 22px/28px ${SERIF};color:${C.ink}">${esc(p.title)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px"><tr>
      <td valign="middle" style="font:13px/20px ${SANS};color:${C.muted}">${esc(propLocation || NA)}</td>
      <td valign="middle" align="right" style="font:700 20px/26px ${SERIF};color:${C.green};white-space:nowrap">${esc(p.price_label || '')}</td>
    </tr></table>`
    : `<div style="padding:14px 0 6px;font:14px/22px ${SANS};color:${C.muted}">${isContact ? 'General contact message, no property selected.' : 'This property has since been removed from the site.'}</div>`;
  const propertyCard = card(isContact ? 'Enquiry Type' : 'Property Details', propertyBody);

  const messageCard = e.message ? `<tr><td colspan="2" style="padding-top:18px">${card('Message', `<div style="padding-top:12px;font:14px/23px ${SANS};color:${C.ink};white-space:pre-wrap">${esc(e.message)}</div>`)}</td></tr>` : '';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only">
<title>${esc(title)}</title>
<style>@media only screen and (max-width:620px){.col{display:block!important;width:100%!important;padding:0 0 18px!important}.pad{padding-left:18px!important;padding-right:18px!important}.h1{font-size:30px!important}}</style>
</head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(`${e.name} enquired${p ? ` about ${p.title}` : ''}. Phone: ${e.phone || NA}`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:${C.paper};border-radius:14px;border-collapse:separate;overflow:hidden;border:1px solid ${C.line}">

  <tr><td class="pad" style="background:${C.green};background-image:linear-gradient(120deg,${C.greenDark} 0%,${C.green} 60%,#1d6a4f 100%);padding:26px 32px;border-bottom:4px solid ${C.gold}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font:700 38px/40px ${SERIF};color:#ffffff;letter-spacing:-0.5px">property<span style="color:${C.gold}">bricks</span></td>
      <td align="right" style="font:600 12px/16px ${SANS};color:#cfe3d6;letter-spacing:2px;text-transform:uppercase">Real Estate Platform</td>
    </tr></table>
  </td></tr>

  <tr><td class="pad" style="padding:34px 32px 8px">
    <div style="font:600 12px/16px ${SANS};letter-spacing:3px;color:${C.muted};text-transform:uppercase">${esc(eyebrow)}</div>
    <div style="width:36px;height:3px;background:${C.gold};margin:8px 0 14px;line-height:3px;font-size:3px">&nbsp;</div>
    <div class="h1" style="font:700 38px/44px ${SERIF};color:${C.ink}">${esc(title)}</div>
    <div style="margin-top:20px;font:700 17px/24px ${SANS};color:${C.ink}">Hello Admin,</div>
    <div style="font:14px/22px ${SANS};color:${C.muted}">${isContact ? 'You have received a new contact message on propertiesExperts.' : 'You have received a new enquiry for a property on propertiesExperts.'}</div>
  </td></tr>

  <tr><td class="pad" style="padding:22px 32px 8px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td class="col" width="55%" valign="top" style="padding-right:9px">${enquirerCard}</td>
      <td class="col" width="45%" valign="top" style="padding-left:9px">${propertyCard}</td>
    </tr>${messageCard}</table>
  </td></tr>

  ${link ? `<tr><td class="pad" align="center" style="padding:24px 32px 6px">
    <a href="${esc(link)}" style="display:inline-block;background:${C.green};color:#ffffff;text-decoration:none;font:700 15px/20px ${SANS};padding:15px 34px;border-radius:10px;border-bottom:3px solid ${C.gold}">Open Property Listing &nbsp;&rarr;</a>
  </td></tr>` : ''}

  <tr><td class="pad" style="padding:22px 32px 8px">
    <div style="background:${C.tint};border:1px solid ${C.line};border-radius:10px;padding:14px 18px;font:13.5px/21px ${SANS};color:${C.greenDark}">Please get in touch with the ${isContact ? 'sender' : 'enquirer'} at the above contact details to take this ${isContact ? 'message' : 'enquiry'} forward. You can also reply to this email.</div>
  </td></tr>

  <tr><td class="pad" style="padding:22px 32px 28px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.line}"><tr>
      <td style="padding-top:18px;font:700 24px/26px ${SERIF};color:${C.green}">property<span style="color:${C.gold}">bricks</span></td>
      <td align="right" style="padding-top:18px;font:12.5px/18px ${SANS};color:${C.muted}">Property Platform for Mumbai &amp; Beyond</td>
    </tr></table>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const lines = [
    title.toUpperCase(), '',
    `Name: ${e.name}`,
    `Email: ${e.email || NA}`,
    `Phone: ${e.phone || NA}`,
    `Location: ${e.location || NA}`,
    `Enquiry received: ${when}`,
  ];
  if (p) lines.push('', `Property: ${p.title}`, `Property location: ${propLocation || NA}`, `Price: ${p.price_label || NA}`);
  if (e.message) lines.push('', `Message: ${e.message}`);
  if (link) lines.push('', `Open property listing: ${link}`);
  lines.push('', `Please get in touch with the ${isContact ? 'sender' : 'enquirer'} at the above contact details.`);

  const subject = oneLine(isContact ? `New contact message from ${e.name}` : `New enquiry: ${p?.title || 'property'} – ${e.name}`);
  return { subject, text: lines.join('\n'), html };
}

module.exports = { build };
