/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const crypto = require('crypto');
let secret = process.env.JWT_SECRET;
if (!secret) {
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET must be set in production.');
  secret = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET is not set. Using a temporary secret; everyone is signed out whenever the server restarts.');
} else if (process.env.NODE_ENV === 'production' && secret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production.');
}
module.exports = { secret, expiresIn: process.env.JWT_EXPIRES_IN || '7d' };
