/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // In production the database certificate is verified (Neon and most managed Postgres hosts use publicly trusted certificates).
  // Only if your host uses a self-signed certificate, set DB_SSL_INSECURE=true to switch verification off (not recommended).
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: process.env.DB_SSL_INSECURE !== 'true' } : undefined,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 20000,
  query_timeout: 20000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000
});
pool.on('error', err => console.error('Unexpected idle PostgreSQL client error', err));
module.exports = pool;