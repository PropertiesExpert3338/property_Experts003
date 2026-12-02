/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Tiny in-memory cache for read-heavy public data (listings, property pages, filters, dashboard numbers).
//  - answers repeat requests from memory instead of asking the database again;
//  - `wrap()` also merges identical requests that arrive at the same moment into ONE database call;
//  - every write route calls clear(), so nothing stays stale after an edit.
// It lives inside one server process, which is exactly what a single Render instance is. If the API is ever scaled to several
// instances, replace this with Redis (same wrap/clear interface) or lower the TTLs.
class TtlCache {
  constructor({ ttl = 30000, max = 300 } = {}) { this.ttl = ttl; this.max = max; this.map = new Map(); this.pending = new Map(); this.gen = 0; }
  get(key) {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.exp < Date.now()) { this.map.delete(key); return undefined; }
    return e.val;
  }
  set(key, val, ttl = this.ttl) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value); // drop the oldest entry
    this.map.set(key, { val, exp: Date.now() + ttl });
  }
  // Returns the cached value, or runs `fn` once (even if 50 requests ask at the same time) and remembers its result.
  // `fn` may return undefined / null (for example "not found"); such answers are returned but never cached.
  async wrap(key, fn, ttl) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    if (this.pending.has(key)) return this.pending.get(key);
    const gen = this.gen;
    const p = Promise.resolve().then(fn).then((val) => { if (val != null && gen === this.gen) this.set(key, val, ttl); return val; }).finally(() => this.pending.delete(key));
    this.pending.set(key, p);
    return p;
  }
  clear() { this.gen += 1; this.map.clear(); this.pending.clear(); } // gen: an answer that was still being fetched during a write is not cached
}
module.exports = { TtlCache, publicCache: new TtlCache({ ttl: 30000, max: 300 }), dashCache: new TtlCache({ ttl: 30000, max: 100 }) };
