/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Keep in sync with backend/src/lib/emailCheck.js.
// Catches mistyped popular mail domains (gmai.com, gmial.com, gmail.con, yaho.com ...).
// Returns the corrected address ("you@gmail.com") or null when nothing looks wrong.
const MAIN = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'live.com', 'rediffmail.com', 'protonmail.com'];
const LEGIT = new Set([...MAIN, 'googlemail.com', 'mail.com', 'email.com', 'yahoo.in', 'yahoo.co.in', 'ymail.com', 'outlook.in',
  'hotmail.co.in', 'aol.com', 'msn.com', 'me.com', 'proton.me', 'pm.me', 'gmx.com', 'zoho.com', 'yandex.com']);
// Typos that are two edits away from the real domain.
const KNOWN = { 'gmai.con': 'gmail.com', 'gmial.con': 'gmail.com', 'gamil.con': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmail.vom': 'gmail.com',
  'gmail.cim': 'gmail.com', 'gmail.xom': 'gmail.com', 'gmail.om': 'gmail.com', 'gmailcom': 'gmail.com', 'gmail.': 'gmail.com' };

// Edit distance where swapping two neighbouring letters (gmial -> gmail) counts as one edit.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function suggestEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  const at = e.lastIndexOf('@');
  if (at < 1) return null;
  const local = e.slice(0, at);
  const domain = e.slice(at + 1);
  if (!domain || LEGIT.has(domain)) return null;
  if (KNOWN[domain]) return `${local}@${KNOWN[domain]}`;
  const near = MAIN.find((m) => distance(domain, m) === 1);
  return near ? `${local}@${near}` : null;
}

export { suggestEmail };
