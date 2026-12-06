/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../config/db');
const { OAuth2Client } = require('google-auth-library');
const { sign, requireAuth } = require('../middleware/auth');
const { suggestEmail } = require('../lib/emailCheck');
const { accessOf } = require('../config/permissions');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT) > 0 ? Number(process.env.AUTH_RATE_LIMIT) : 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Please try again in a few minutes.' } });
// Failed sign-ins are also counted per account, so an attacker spreading guesses over many IP addresses is still stopped.
// Successful logins are not counted. After 10 failures the account waits 15 minutes.
const perAccount = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => `acct:${String(req.body?.email || '').trim().toLowerCase().slice(0, 254) || 'none'}`,
  message: { error: 'Too many failed sign-in attempts for this account. Please try again in 15 minutes.' },
});
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const googleClient = process.env.GOOGLE_CLIENT_ID ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID) : null;
// The browser gets no role or permission list to interpret: only the finished answer from the server (`access`).
const publicUser = (u) => ({ id: Number(u.id), name: u.name, email: u.email, access: accessOf(u) });
// Compared against when the email is unknown, so "no such user" and "wrong password" take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Public sign-up. The role is never read from the request: every self-registered account is a 'user'.
router.post('/register', limiter, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!name || name.length > 100) return res.status(400).json({ error: 'Enter your name (up to 100 characters).' });
    if (!EMAIL.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
    const fix = suggestEmail(email);
    if (fix) return res.status(400).json({ error: `That email looks mistyped. Did you mean ${fix}?` });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    if (Buffer.byteLength(password) > 72) return res.status(400).json({ error: 'Password is too long (72 characters maximum).' });
    const hash = await bcrypt.hash(password, 12);
    const r = await db.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'user') RETURNING id,name,email,role,permissions,see_all", [name, email, hash]);
    res.status(201).json({ token: sign(r.rows[0]), user: publicUser(r.rows[0]) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
    next(e);
  }
});

router.post('/login', limiter, perAccount, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const r = await db.query('SELECT id,name,email,role,password_hash,permissions,see_all,active FROM users WHERE lower(email)=$1', [email]);
    const u = r.rows[0];
    const ok = await bcrypt.compare(password, u && u.password_hash ? u.password_hash : DUMMY_HASH);
    if (u && !u.password_hash) return res.status(401).json({ error: 'This account uses Google sign-in. Choose "Continue with Google".' });
    if (!u || !ok) return res.status(401).json({ error: 'Incorrect email or password.' });
    if (u.active === false) return res.status(403).json({ error: 'This account has been deactivated. Please contact your administrator.' });
    res.json({ token: sign(u), user: publicUser(u) });
  } catch (e) { next(e); }
});

// Google sign-in. The browser sends the ID token Google issued; it is verified here (signature, audience, expiry)
// and the account is matched by the verified email. The role is never taken from the request.
router.post('/google', limiter, async (req, res, next) => {
  try {
    if (!googleClient) return res.status(503).json({ error: 'Google sign-in is not set up on this server.' });
    const credential = String(req.body.credential || '');
    if (!credential || credential.length > 4096) return res.status(400).json({ error: 'Google sign-in failed. Please try again.' });
    let p;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
      p = ticket.getPayload();
    } catch (e) { console.error('Google token rejected:', e.message); return res.status(401).json({ error: 'Google sign-in failed. Please try again.' }); } // logged: audience mismatch means the client IDs differ
    const email = String(p.email || '').trim().toLowerCase();
    if (!p.sub || !email || p.email_verified !== true) return res.status(401).json({ error: 'Your Google email address is not verified.' });
    const name = String(p.name || email.split('@')[0]).trim().slice(0, 100);

    const found = await db.query('SELECT id,name,email,role,google_sub,permissions,see_all,active FROM users WHERE google_sub=$1 OR lower(email)=$2 ORDER BY (google_sub=$1) DESC LIMIT 1', [p.sub, email]);
    let u = found.rows[0];
    if (u && u.google_sub && u.google_sub !== p.sub) return res.status(409).json({ error: 'This email is linked to a different Google account.' });
    if (u && !u.google_sub) await db.query('UPDATE users SET google_sub=$1 WHERE id=$2', [p.sub, u.id]); // first Google login for an existing account
    if (u && u.active === false) return res.status(403).json({ error: 'This account has been deactivated. Please contact your administrator.' });
    if (!u) {
      const r = await db.query("INSERT INTO users(name,email,password_hash,role,google_sub) VALUES($1,$2,NULL,'user',$3) RETURNING id,name,email,role,permissions,see_all", [name, email, p.sub]);
      u = r.rows[0];
    }
    res.json({ token: sign(u), user: publicUser(u) });
  } catch (e) { next(e); }
});

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
