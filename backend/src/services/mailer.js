/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const nodemailer = require('nodemailer');

// General-purpose sender for reminders, digests and quotations. (Enquiry alerts keep their own sender in notify.js.)
const configured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

let transport;
const getTransport = () => {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: process.env.SMTP_SECURE === 'true' || port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 20000, greetingTimeout: 15000, socketTimeout: 30000,
    });
  }
  return transport;
};

/** Sends one email. Throws on failure so callers can decide whether to retry; use `configured()` first. */
async function sendMail({ to, subject, text, html, attachments, replyTo }) {
  if (!configured()) throw Object.assign(new Error('Email is not set up on this server (SMTP settings are missing).'), { status: 503 });
  return getTransport().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, replyTo, subject, text, html, attachments });
}

module.exports = { configured, sendMail };
