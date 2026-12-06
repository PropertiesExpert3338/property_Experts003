/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
require('dotenv').config();
require('./config/auth'); // fails fast in production if JWT_SECRET is missing
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const properties = require('./routes/properties');
const listings = require('./routes/listings');
const panoramas = require('./routes/panoramas');
const media = require('./routes/media');
const auth = require('./routes/auth');
const enquiries = require('./routes/enquiries');
const crm = require('./routes/crm');
const users = require('./routes/users');
const analytics = require('./routes/analytics');
const jobsRoute = require('./routes/jobs');
const { startScheduler } = require('./services/jobs');
const rateLimit = require('express-rate-limit');
const app = express();
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1); // Render sits behind one proxy; needed for per-IP rate limits
const allowedOrigins = new Set([
  'https://property-experts003-eyhn.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.FRONTEND_URL || '').split(',').map((x) => x.trim().replace(/\/+$/, '')).filter(Boolean),
]);
app.use(cors({
  origin(origin, cb) { cb(null, !origin || allowedOrigins.has(origin)); },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(helmet());
app.use(compression()); // gzip every JSON / text response: listing pages shrink by roughly 80-90%
app.use(express.json({ limit: '1mb' }));
// Overall ceiling per IP for every API call (the sign-in and enquiry forms have tighter limits of their own).
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: Math.max(Number(process.env.API_RATE_LIMIT) || 300, 1), standardHeaders: 'draft-7', legacyHeaders: false, skip: (req) => req.path === '/health', message: { error: 'Too many requests. Please slow down.' } }));
app.get('/', (_req, res) => res.json({ status: 'success', message: 'propertiesExperts Backend is running!' }));
app.get('/api/health', (_req,res)=>res.json({ok:true,service:'estate-api'}));
app.use('/api/auth', auth);
app.use('/api/properties', properties);
app.use('/api/listings', listings);
app.use('/api/panoramas', panoramas);
app.use('/api/enquiries', enquiries);
app.use('/api/crm', crm);
app.use('/api/users', users);
app.use('/api/analytics', analytics);
app.use('/api/jobs', jobsRoute);
app.use('/api/media', media);
app.use((err,_req,res,_next)=>{ console.error(err); const status = err.status || 500; const message = err.type === 'entity.too.large' ? 'Each image must be 4 MB or smaller.' : process.env.NODE_ENV==='production'?'Request failed':err.message; res.status(status).json({error:message}); });
if (require.main === module) {
  const port = process.env.PORT || 5000;
  const server = app.listen(port, () => { console.log(`API listening on ${port}`); startScheduler(); });
  // Render's load balancer keeps connections open for 60 s; Node must keep them open longer, or the occasional request on a reused
  // connection fails with a 502.
  server.keepAliveTimeout = 65 * 1000;
  server.headersTimeout = 66 * 1000;
}

module.exports = app;
