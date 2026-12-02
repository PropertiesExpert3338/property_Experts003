/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Black-box security test for the Haven API. It talks to a RUNNING server the way an attacker's browser or curl would;
// the frontend is not involved at all, which is the point: it proves the rules are enforced on the server.
//
//   1. Use a THROWAWAY database (the test creates users, properties and enquiries).
//   2. Start the API with a high sign-in limit so the test is not throttled:  AUTH_RATE_LIMIT=1000 npm start
//   3. Run:  API=http://localhost:5000/api ADMIN_EMAIL=... ADMIN_PASSWORD=... JWT_SECRET=<the server's JWT_SECRET> npm run test:security
//
// Refuses to run against anything but localhost unless ALLOW_REMOTE=1.
const jwt = require('jsonwebtoken');
const B = process.env.API || 'http://localhost:5000/api';
const SECRET = process.env.JWT_SECRET, ADMIN_EMAIL = process.env.ADMIN_EMAIL, ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!SECRET || !ADMIN_EMAIL || !ADMIN_PASSWORD) { console.error('Set JWT_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD (see the comment at the top of this file).'); process.exit(2); }
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(B) && process.env.ALLOW_REMOTE !== '1') { console.error('Refusing to run against a non-local API (it creates test data). Set ALLOW_REMOTE=1 to override.'); process.exit(2); }
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`); };
const call = async (method, path, { token, body, headers = {} } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j, h: r.headers };
};
const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).j?.token;
const stamp = Date.now();

async function accessControl() {
  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  ok('admin can log in', !!admin);

  // --- 1. anonymous access to protected endpoints
  const protectedGets = ['/auth/me', '/crm/prospects', '/crm/customers', '/enquiries', '/users', '/users/assignable', '/users/catalog', '/analytics', '/crm/prospects/1', '/crm/customers/1', '/crm/quotations/1/pdf'];
  for (const p of protectedGets) { const r = await call('GET', p); ok(`anon GET ${p} -> 401`, r.s === 401, r.s); }
  const protectedWrites = [['POST', '/properties'], ['PUT', '/properties/1'], ['DELETE', '/properties/1'], ['PUT', '/properties/1/plot'], ['DELETE', '/properties/1/plot'], ['PATCH', '/enquiries/1'], ['DELETE', '/enquiries/1'], ['POST', '/users'], ['PATCH', '/users/1'], ['DELETE', '/users/1'], ['POST', '/users/1/reset-password'], ['POST', '/jobs/run/all'], ['POST', '/crm/prospects/1/convert'], ['PATCH', '/crm/customers/1/assign'], ['POST', '/crm/customers/1/quotations'], ['POST', '/crm/quotations/1/send']];
  for (const [m, p] of protectedWrites) { const r = await call(m, p, { body: {} }); ok(`anon ${m} ${p} -> 401`, r.s === 401, r.s); }

  // --- 2. self-registered customer ("user" role) must be blocked everywhere in the admin area
  const email = `cust${Date.now()}@test.com`;
  const reg = await call('POST', '/auth/register', { body: { name: 'Eve', email, password: 'password123', role: 'admin', permissions: { properties: ['view', 'create', 'edit', 'delete'] }, see_all: true, access: { admin: true } } });
  ok('register works', reg.s === 201, reg.s);
  ok('register ignores role/permissions in body (access.admin false)', reg.j?.user?.access?.admin === false && reg.j?.user?.access?.crm === false, JSON.stringify(reg.j?.user?.access));
  const cust = reg.j?.token;
  for (const p of protectedGets.filter((x) => x !== '/auth/me')) { const r = await call('GET', p, { token: cust }); ok(`customer GET ${p} -> 403`, r.s === 403, r.s); }
  for (const [m, p] of protectedWrites) { const r = await call(m, p, { token: cust, body: {} }); ok(`customer ${m} ${p} -> 403`, r.s === 403, r.s); }

  // --- 3. forged / tampered tokens
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify({ sub: '1' })).toString('base64url') + '.';
  ok('alg=none token rejected', (await call('GET', '/users', { token: none })).s === 401);
  const wrong = jwt.sign({ sub: '1' }, 'not-the-secret', { algorithm: 'HS256' });
  ok('token signed with wrong secret rejected', (await call('GET', '/users', { token: wrong })).s === 401);
  const expired = jwt.sign({ sub: '1' }, SECRET, { expiresIn: -10 });
  ok('expired token rejected', (await call('GET', '/users', { token: expired })).s === 401);
  ok('sub with SQL payload rejected', (await call('GET', '/users', { token: jwt.sign({ sub: "1 OR 1=1" }, SECRET) })).s === 401);
  ok('role claim inside a valid token is ignored', (await call('GET', '/users', { token: jwt.sign({ sub: String(reg.j.user.id), role: 'admin' }, SECRET) })).s === 403);

  // --- 4. staff with partial permissions
  const sEmail = `staff${Date.now()}@test.com`;
  const mk = await call('POST', '/users', { token: admin, body: { name: 'Staff One', email: sEmail, password: 'staffpass123', permissions: { properties: ['view'], prospects: ['view', 'edit'] }, see_all: false } });
  ok('admin can create staff', mk.s === 201, JSON.stringify(mk.j));
  const staff = await login(sEmail, 'staffpass123');
  ok('staff cannot create property (has view only)', (await call('POST', '/properties', { token: staff, body: { title: 'x' } })).s === 403);
  ok('staff cannot delete property', (await call('DELETE', '/properties/1', { token: staff })).s === 403);
  ok('staff cannot read dashboard (no dashboard perm)', (await call('GET', '/analytics', { token: staff })).s === 403);
  ok('staff cannot read enquiries (no perm)', (await call('GET', '/enquiries', { token: staff })).s === 403);
  ok('staff cannot read customers (no perm)', (await call('GET', '/crm/customers', { token: staff })).s === 403);
  ok('staff CAN read prospects (has perm)', (await call('GET', '/crm/prospects', { token: staff })).s === 200);
  ok('staff cannot manage users', (await call('GET', '/users', { token: staff })).s === 403);
  ok('staff cannot run jobs', (await call('POST', '/jobs/run/all', { token: staff })).s === 403);
  ok('staff cannot assign customers', (await call('PATCH', '/crm/customers/1/assign', { token: staff, body: { staff_id: 1 } })).s === 403);
  const me = await call('GET', '/auth/me', { token: staff });
  ok('/auth/me reports only granted modules', JSON.stringify(me.j?.user?.access?.modules) === JSON.stringify({ properties: ['view'], prospects: ['view', 'edit'] }), JSON.stringify(me.j?.user?.access));
  ok('/auth/me never returns password_hash', !JSON.stringify(me.j).includes('password'));

  // --- 5. admin tries to give staff the admin role / privilege-escalation through PATCH
  const sid = mk.j?.id;
  const esc = await call('PATCH', `/users/${sid}`, { token: admin, body: { role: 'admin' } });
  ok('PATCH /users role=admin is not accepted (nothing to update)', esc.s === 400, esc.s + JSON.stringify(esc.j));
  ok('admin cannot edit own account via team API', (await call('PATCH', `/users/${(await call('GET', '/auth/me', { token: admin })).j.user.id}`, { token: admin, body: { active: false } })).s === 400);

  // --- 6. deactivated staff lose access immediately (token still valid)
  await call('PATCH', `/users/${sid}`, { token: admin, body: { active: false } });
  ok('deactivated staff token stops working at once', (await call('GET', '/crm/prospects', { token: staff })).s === 401);
  ok('deactivated staff cannot log in', (await call('POST', '/auth/login', { body: { email: sEmail, password: 'staffpass123' } })).s === 403);

  // --- 7. injection attempts on public filters
  for (const [k, v] of [['q', "' OR 1=1 --"], ['city', "x'; DROP TABLE properties;--"], ['sort', 'p.id; DROP TABLE users'], ['type', "' UNION SELECT password_hash FROM users--"], ['budget', "1' OR '1'='1"]]) {
    const r = await call('GET', `/properties?${k}=${encodeURIComponent(v)}`);
    ok(`SQL injection via ${k} is harmless`, r.s === 200 && Array.isArray(r.j?.data) && !JSON.stringify(r.j).includes('password_hash'), r.s);
  }
  ok('properties table still exists after injection tests', (await call('GET', '/properties?limit=1')).j?.total > 0);
  ok('non-numeric property id -> 404 not 500', (await call('GET', '/properties/1;select')).s === 404);

  // --- 8. error / header hygiene
  const bad = await fetch(B + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
  const badTxt = await bad.text();
  ok('malformed JSON does not leak stack trace', !/at .*\.js:\d+/.test(badTxt), badTxt.slice(0, 120));
  const h = await fetch(B + '/health');
  ok('helmet headers present', !!h.headers.get('x-content-type-options') && !h.headers.get('x-powered-by') === true, [...h.headers.keys()].join(','));
  const cors = await fetch(B + '/properties', { headers: { Origin: 'https://evil.example' } });
  ok('CORS does not allow a foreign origin', cors.headers.get('access-control-allow-origin') !== 'https://evil.example' && cors.headers.get('access-control-allow-origin') !== '*', cors.headers.get('access-control-allow-origin'));

  // --- 9. enquiry rules
  ok('property enquiry needs sign-in', (await call('POST', '/enquiries', { body: { source: 'enquiry', name: 'x', phone: '9876543210', propertyId: 1 } })).s === 401);
  ok('contact form works anonymously', (await call('POST', '/enquiries', { body: { source: 'contact', name: 'Anon', email: 'a@b.com', message: 'hello' } })).s === 201);

  // --- 10. media listing
  const media = await call('GET', '/media');
  console.log('INFO  anonymous GET /media ->', media.s, media.j?.data ? `${media.j.data.length} rows, keys: ${Object.keys(media.j.data[0] || {}).join(',')}` : '');

  // --- 11. brute-force protection on login
  // use a throwaway account: failed attempts lock the account they target for 15 minutes
  const target = `brute${stamp}@test.com`;
  await call('POST', '/auth/register', { body: { name: 'Brute', email: target, password: 'correct-horse-9' } });
  let limited = false; for (let i = 0; i < 25; i++) { const r = await call('POST', '/auth/login', { body: { email: target, password: 'wrong' + i } }); if (r.s === 429) { limited = true; break; } }
  ok('login is rate-limited after repeated failures', limited);
}

async function fixesAndIsolation() {
  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);

  // /api/media is no longer public
  ok('anon GET /media -> 401', (await call('GET', '/media')).s === 401);
  const custReg = await call('POST', '/auth/register', { body: { name: 'Cust', email: `c${stamp}@test.com`, password: 'password123' } });
  const cust = custReg.j.token;
  ok('customer GET /media -> 403', (await call('GET', '/media', { token: cust })).s === 403);
  ok('admin GET /media -> 200', (await call('GET', '/media', { token: admin })).s === 200);

  // city written with odd spelling is stored with the existing spelling
  const base = { title: 'Case Test', property_main_type: 'Properties', property_subtype: 'Apartment', state: 'Maharashtra', price_label: '₹90 Lac' };
  const made = await call('POST', '/properties', { token: admin, body: { ...base, city: '  nASHik   ' } });
  ok('new property with city "  nASHik   " is saved as "Nashik"', made.s === 201 && made.j.city === 'Nashik', JSON.stringify(made.j).slice(0, 150));
  const made2 = await call('POST', '/properties', { token: admin, body: { ...base, title: 'Two Words', city: 'navi   mumbai' } });
  ok('internal extra spaces collapsed and existing spelling reused ("Navi Mumbai")', made2.j.city === 'Navi Mumbai', made2.j.city);
  const facets = (await call('GET', '/properties/facets')).j.cities;
  ok('facets list every city once', new Set(facets.map((c) => c.toLowerCase())).size === facets.length, facets.join('|'));
  await call('DELETE', `/properties/${made.j.id}`, { token: admin }); await call('DELETE', `/properties/${made2.j.id}`, { token: admin });

  // staff data isolation
  const mkStaff = async (name, perms, see_all = false) => {
    const email = `${name}${stamp}@test.com`;
    const r = await call('POST', '/users', { token: admin, body: { name, email, password: 'staffpass123', permissions: perms, see_all } });
    return { id: r.j.id, email, token: await login(email, 'staffpass123') };
  };
  const full = { prospects: ['view', 'edit'], customers: ['view', 'edit'], conversations: ['view', 'create'] };
  const A = await mkStaff('alice', full), Bs = await mkStaff('bob', full), C = await mkStaff('carol', full, true);
  const D = await mkStaff('dave', { prospects: ['view', 'edit'], customers: ['view'] }); // no conversations permission
  const prop = (await call('GET', '/properties?limit=1')).j.data[0];
  const enq = await call('POST', '/enquiries', { token: cust, body: { source: 'enquiry', name: 'Buyer One', phone: '9876543210', propertyId: prop.id, message: 'interested' } });
  ok('customer enquiry creates a prospect', enq.s === 201, JSON.stringify(enq.j));
  const pros = (await call('GET', '/crm/prospects', { token: A.token })).j.data.find((p) => p.name === 'Buyer One');
  const conv = await call('POST', `/crm/prospects/${pros.id}/convert`, { token: A.token });
  ok('alice converts the prospect', conv.s === 201, JSON.stringify(conv.j));
  const cid = conv.j.customer_id;
  ok("alice can open her customer", (await call('GET', `/crm/customers/${cid}`, { token: A.token })).s === 200);
  ok("bob CANNOT open alice's customer (404)", (await call('GET', `/crm/customers/${cid}`, { token: Bs.token })).s === 404);
  ok("bob's customer list does not contain it", !(await call('GET', '/crm/customers', { token: Bs.token })).j.data.some((c) => String(c.id) === String(cid)));
  ok("bob CANNOT add a conversation to it", (await call('POST', `/crm/customers/${cid}/conversations`, { token: Bs.token, body: { comm_type: 'Call', details: 'hi' } })).s === 404);
  ok("bob CANNOT change its interest level", (await call('PATCH', `/crm/customers/${cid}`, { token: Bs.token, body: { interest_level: 'low' } })).s === 404);
  ok("carol (see all) CAN open it", (await call('GET', `/crm/customers/${cid}`, { token: C.token })).s === 200);
  ok("dave (no conversations permission) cannot add conversations", (await call('POST', `/crm/customers/${cid}/conversations`, { token: D.token, body: { comm_type: 'Call', details: 'hi' } })).s === 403);
  ok("alice CAN add a conversation", (await call('POST', `/crm/customers/${cid}/conversations`, { token: A.token, body: { comm_type: 'Call', details: 'hello' } })).s === 201);
  ok("staff cannot give a customer to someone else", (await call('PATCH', `/crm/customers/${cid}/assign`, { token: A.token, body: { staff_id: Bs.id } })).s === 403);

  // resetting a password signs out the old session
  const E = await mkStaff('erin', { prospects: ['view'] });
  ok('erin session works', (await call('GET', '/crm/prospects', { token: E.token })).s === 200);
  await new Promise((r) => setTimeout(r, 1100));
  const reset = await call('POST', `/users/${E.id}/reset-password`, { token: admin, body: { password: 'brandnewpass99' } });
  ok('admin resets erin password', reset.s === 200, JSON.stringify(reset.j));
  ok('erin OLD token is rejected after reset', (await call('GET', '/crm/prospects', { token: E.token })).s === 401);
  ok('old password no longer works', (await call('POST', '/auth/login', { body: { email: E.email, password: 'staffpass123' } })).s === 401);
  const newTok = await login(E.email, 'brandnewpass99');
  ok('new password works and its token is accepted', !!newTok && (await call('GET', '/crm/prospects', { token: newTok })).s === 200);

  // per-account throttle: 10 failures, then locked even though the IP limiter (20) is not reached yet
  const victim = `victim${stamp}@test.com`;
  await call('POST', '/auth/register', { body: { name: 'Victim', email: victim, password: 'correct-horse-9' } });
  let last; for (let i = 0; i < 11; i++) last = await call('POST', '/auth/login', { body: { email: victim, password: 'wrong' + i } });
  ok('11th wrong password for one account -> 429 (per-account lock)', last.s === 429 && /this account/i.test(last.j?.error || ''), last.s + JSON.stringify(last.j));
}

(async () => {
  await accessControl();
  await fixesAndIsolation();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
