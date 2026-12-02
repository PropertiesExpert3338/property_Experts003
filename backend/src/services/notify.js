/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const nodemailer = require('nodemailer');
const { build } = require('./enquiryEmail');

const recipients = () => (process.env.ENQUIRY_NOTIFY_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
const configured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && recipients().length);

let transport;
const getTransport = () => {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: process.env.SMTP_SECURE === 'true' || port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 20000,
    });
  }
  return transport;
};

// Turns a raw mail error into something that says what to change.
const hint = (err) => {
  const m = `${err.code || ''} ${err.message || ''}`;
  const where = `${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587}`;
  if (/EBADNAME|ENOTFOUND|EAI_AGAIN/i.test(m)) return `SMTP_HOST must be a server name such as smtp.gmail.com, not an email address (currently "${process.env.SMTP_HOST}").`;
  if (/EAUTH|Invalid login|Username and Password|535/i.test(m)) return 'The mail server rejected the login. For Gmail use an App password (not your normal password) as SMTP_PASS.';
  if (/timeout|ETIMEDOUT|ECONNREFUSED|ESOCKET|ECONNECTION/i.test(m)) return `Cannot reach ${where}. A firewall, antivirus or your network is probably blocking that port. Try SMTP_PORT=465 (SMTP_SECURE is applied automatically), or SMTP_PORT=2525 with Brevo.`;
  return '';
};

if (!configured()) console.warn('Enquiry emails are OFF: set SMTP_HOST, SMTP_USER, SMTP_PASS and ENQUIRY_NOTIFY_TO. Enquiries are still saved and visible in the admin dashboard.');

// Checks the mail settings once at startup so a wrong value shows up immediately, not on the first enquiry.
if (configured()) {
  getTransport().verify()
    .then(() => console.log(`Enquiry email is ready (${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587}).`))
    .catch((err) => console.error('Enquiry email is NOT working:', err.message, hint(err) ? `\n  -> ${hint(err)}` : ''));
}

const siteUrl = () => (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');

/**
 * Emails one enquiry to every address in ENQUIRY_NOTIFY_TO.
 * Returns 'sent' | 'failed' | 'skipped'. Never throws: the enquiry is already saved, so a mail problem must not fail the visitor's form.
 */
async function notifyEnquiry(e) {
  if (!configured()) return 'skipped';
  const link = e.property && siteUrl() ? `${siteUrl()}/property/${e.property.id}` : '';
  const when = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })} IST`;
  const { subject, text, html } = build(e, { link, when });
  try {
    await getTransport().sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: recipients(),
      replyTo: e.email || undefined, // replying goes to the visitor when they gave an email
      subject, text, html,
    });
    return 'sent';
  } catch (err) {
    console.error('Enquiry email failed:', err.message, hint(err) ? `\n  -> ${hint(err)}` : '');
    return 'failed';
  }
}

module.exports = { notifyEnquiry };
