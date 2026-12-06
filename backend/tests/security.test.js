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
// Part 3 (client listings, 360° tours, abuse limits) also needs the server started with LISTING_SUBMIT_GAP_SECONDS=1 (so the
// test does not wait 30 s between listings). Set DATABASE_URL (same throwaway database) to also run the checks that need
// rooms/hotspots to exist (they are created directly in the database, because uploading a picture needs a real R2 bucket).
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
  let raw = ''; try { raw = await r.text(); } catch {}
  let j = null; try { j = JSON.parse(raw); } catch {}
  return { s: r.status, j, h: r.headers, raw };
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
  const loopback = await fetch(B + '/health', { headers: { Origin: 'http://127.0.0.1:5173' } });
  ok('CORS allows the Vite loopback origin for local testing', loopback.headers.get('access-control-allow-origin') === 'http://127.0.0.1:5173', loopback.headers.get('access-control-allow-origin'));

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
  await call('POST', '/properties', { token: admin, body: { ...base, title: 'Spelling Seed', city: 'Navi Mumbai' } }); // the spelling to be reused (a fresh database has no such city)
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

// ---------------------------------------------------------------------------------------------------------------------------
// Part 3 (Task 14): client listings, 360° tours and abuse limits
// ---------------------------------------------------------------------------------------------------------------------------
const fs = require('fs'); const nodePath = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PRIVATE = ['Zed Private Owner', '+919812345670', '9812345670', 'Flat 9 Hidden Heights'];
const leaksOf = (raw) => PRIVATE.filter((x) => raw.includes(x)).concat(/owner_(name|phone|address)|listing_owners|object_key|size_bytes/.test(raw) ? ['internal field'] : []);
const XSS = '<script>alert(1)</script>';
const newListing = (extra = {}) => ({
  title: `Abuse test ${Math.random().toString(36).slice(2, 7)}`, property_main_type: 'Properties', property_subtype: 'Luxury Villa', city: 'Nashik', price_label: '₹1.2 Cr',
  bedrooms: 3, bathrooms: 2, area_sqft: 1800, description: 'Nice home', property_address: 'Plot 5, Gangapur Road, Nashik',
  owner_name: 'Zed Private Owner', owner_phone: '98123 45670', owner_address: 'Flat 9 Hidden Heights, Pune', ...extra,
});
const uuid = () => require('crypto').randomUUID();

async function clientListingsAndTours() {
  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const reg = async (name) => { const r = await call('POST', '/auth/register', { body: { name, email: `${name.toLowerCase()}${stamp}@test.com`, password: 'password123' } }); return { token: r.j?.token, id: r.j?.user?.id }; };
  const A = await reg('Zara'), Bb = await reg('Ben'), Cc = await reg('Cleo');
  ok('three test customers registered', !!A.token && !!Bb.token && !!Cc.token);
  const mkStaff = async (name, permissions) => { const email = `${name}${stamp}@test.com`; await call('POST', '/users', { token: admin, body: { name, email, password: 'staffpass123', permissions, see_all: true } }); return login(email, 'staffpass123'); };
  const full = {}; for (const m of ['dashboard', 'properties', 'prospects', 'customers', 'enquiries', 'conversations', 'visits', 'quotations']) full[m] = ['view', 'create', 'edit', 'delete'];
  const staffAll = await mkStaff('zstaffall', full), staffView = await mkStaff('zstaffview', { properties: ['view'], prospects: ['view'] });
  ok('staff accounts exist', !!staffAll && !!staffView);

  // ---- create: forbidden fields in the body are ignored
  const forged = await call('POST', '/listings', { token: A.token, body: newListing({ role: 'admin', listing_source: 'admin', listing_status: 'unpublished', featured: true, tag: 'Premium', created_by: 1, id: 1, images: ['https://evil.example/x.jpg'], access: { admin: true } }) });
  ok('user can list a property', forged.s === 201, `${forged.s} ${forged.raw || ''}`);
  const id = forged.j?.id;
  ok('body field featured is ignored', forged.j?.featured === false, JSON.stringify(forged.j?.featured));
  ok('body field tag is ignored', forged.j?.tag == null, JSON.stringify(forged.j?.tag));
  ok('body field listing_status is ignored (server decides: published or pending, never the forged "unpublished")', ['published', 'pending'].includes(forged.j?.listing_status), forged.j?.listing_status);
  ok('body field id is ignored (a new row was made)', String(id) !== '1');
  ok('body field images is ignored', (forged.j?.images || []).length === 0);
  const mine = await call('GET', '/listings/mine', { token: A.token });
  ok('body field created_by is ignored (the listing belongs to the signed-in user, not user 1)', mine.j?.data?.some((x) => String(x.id) === String(id)));
  const adm = await call('GET', '/properties/admin?source=client&limit=100', { token: admin });
  const row = adm.j?.data?.find((x) => String(x.id) === String(id));
  ok('body field listing_source is ignored (admin sees it as a client listing)', row?.client === true, JSON.stringify(row?.client));
  ok('body field featured is ignored (admin view)', row?.featured === false);
  ok('body field role did not change the account (still no admin or CRM access)', (await call('GET', '/auth/me', { token: A.token })).j?.user?.access?.admin === false && (await call('GET', '/users', { token: A.token })).s === 403);

  // ---- rate limit on creating listings
  const quick = await call('POST', '/listings', { token: A.token, body: newListing() });
  ok('a second listing right after the first is rate limited (429)', quick.s === 429, quick.s);

  // ---- validation of owner/property text fields (each case waits out the 1 s gap; the limiter counts every attempt)
  const cases = [
    ['phone: 5 digits', { owner_phone: '12345' }], ['phone: starts with 3', { owner_phone: '3812345670' }], ['phone: letters', { owner_phone: 'abcdefghij' }],
    ['phone: an object', { owner_phone: { $gt: '' } }], ['phone: an array', { owner_phone: ['9812345670'] }],
    ['name: 1 character', { owner_name: 'A' }], ['name: 81 characters', { owner_name: 'N'.repeat(81) }], ['name: an object', { owner_name: { a: 1 } }],
    ['owner address: 4 characters', { owner_address: 'abcd' }], ['owner address: 301 characters', { owner_address: 'a'.repeat(301) }],
    ['property address: 4 characters', { property_address: 'abcd' }], ['property address: 301 characters', { property_address: 'a'.repeat(301) }],
    ['title: missing', { title: '' }], ['property type: not in the list', { property_subtype: 'Spaceship' }],
  ];
  for (const [name, extra] of cases) { await sleep(1150); const r = await call('POST', '/listings', { token: Cc.token, body: newListing(extra) }); ok(`rejected: ${name}`, r.s === 400, `${r.s} ${r.raw || JSON.stringify(r.j)}`); }
  await sleep(1150);
  const edge = await call('POST', '/listings', { token: Cc.token, body: newListing({ owner_name: 'Ab', owner_address: 'a'.repeat(300), property_address: 'abcde' }) });
  ok('accepted at the limits: 2-char name, 300-char address, 5-char property address', edge.s === 201, `${edge.s} ${edge.raw || JSON.stringify(edge.j)}`);

  // ---- text with script tags is stored as plain text and served as JSON (React escapes it; there is no raw-HTML rendering anywhere)
  await sleep(1150);
  const xss = await call('POST', '/listings', { token: Cc.token, body: newListing({ title: `T ${XSS}`, description: XSS, property_address: `Addr ${XSS}`, owner_name: `Zed ${XSS}`, owner_address: `Own ${XSS} street` }) });
  ok('text containing <script> is accepted as plain text', xss.s === 201, `${xss.s} ${xss.raw || ''}`);
  if (xss.s === 201) {
    const pubRes = await fetch(B + `/properties/${xss.j.id}`);
    const pubTxt = await pubRes.text();
    ok('public page data comes back as JSON, never as HTML', /application\/json/.test(pubRes.headers.get('content-type') || '') && pubRes.headers.get('x-content-type-options') === 'nosniff', pubRes.headers.get('content-type'));
    ok('the script text is returned as an ordinary JSON string for the UI to escape', JSON.parse(pubTxt).description === XSS);
  }
  const SRC = nodePath.join(__dirname, '..', '..', 'frontend', 'src');
  if (fs.existsSync(SRC)) {
    const bad = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const full = nodePath.join(d, f.name); if (f.isDirectory()) walk(full); else if (/\.(jsx?|tsx?)$/.test(f.name) && /dangerouslySetInnerHTML|\.innerHTML\s*=|document\.write\(|insertAdjacentHTML/.test(fs.readFileSync(full, 'utf8'))) bad.push(nodePath.relative(SRC, full)); } };
    walk(SRC);
    ok('frontend never renders raw HTML (no dangerouslySetInnerHTML / innerHTML / document.write)', bad.length === 0, bad.join(', '));
  } else console.log('SKIP  frontend source scan (frontend/ folder not next to backend/)');

  // ---- user A versus user B: listing, plot, photos
  const plot = { unit: 'ft', points: [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 250 }], lengths: [15, 10, 12] };
  ok('A can save the plot of her own listing', (await call('PUT', `/listings/${id}/plot`, { token: A.token, body: plot })).s === 200);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const upload = (token) => fetch(B + `/listings/${id}/images`, { method: 'POST', headers: { 'Content-Type': 'image/png', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: png }).then((r) => r.status);
  const strangers = [['user B', Bb.token], ['staff with view only', staffView], ['staff with every permission', staffAll]];
  for (const [who, token] of strangers) {
    for (const [m, path, body] of [['GET', `/listings/${id}`], ['PUT', `/listings/${id}`, newListing()], ['DELETE', `/listings/${id}`], ['PUT', `/listings/${id}/plot`, plot], ['DELETE', `/listings/${id}/plot`], ['DELETE', `/listings/${id}/images/1`]]) {
      const r = await call(m, path, { token, body }); ok(`${who} ${m} ${path.replace(String(id), ':id')} -> 404`, r.s === 404, r.s);
    }
    const s = await upload(token); ok(`${who} POST /listings/:id/images -> 404 (503 only if this test server has no R2 set up)`, s === 404 || s === 503, s);
  }
  ok("B's own list is empty", (await call('GET', '/listings/mine', { token: Bb.token })).j?.data?.length === 0);
  ok("A's plot is still there after the attacks", (await call('GET', `/properties/${id}/plot`)).j?.plot?.lengths?.length === 3);

  // ---- the admin client-details endpoint
  const D = `/crm/client-listings/${id}`;
  ok('anonymous client details -> 401', (await call('GET', D)).s === 401);
  for (const [who, token] of [['the owner (plain user)', A.token], ['another plain user', Bb.token], ['staff with view only', staffView], ['staff with every permission ticked', staffAll]]) ok(`${who} client details -> 403`, (await call('GET', D, { token })).s === 403);
  const det = await call('GET', D, { token: admin });
  ok('admin can read client details', det.s === 200 && det.j?.owner?.name === 'Zed Private Owner', det.s);

  // ---- presign: wrong owner, type, size, prefix (all refused before anything is uploaded)
  const P = (token, b) => call('POST', '/panoramas/presign', { token, body: b });
  const good = { property_id: id, content_type: 'image/webp', size_bytes: 1000000 };
  ok('presign: B for A\'s listing -> 404', (await P(Bb.token, good)).s === 404);
  ok('presign: staff with view only -> 404', (await P(staffView, good)).s === 404);
  ok('presign: anonymous -> 401', (await P(undefined, good)).s === 401);
  ok('presign: property_id of a team listing / missing listing -> 404', (await P(A.token, { ...good, property_id: 999999999 })).s === 404 && (await P(A.token, { ...good, property_id: 'abc' })).s === 404);
  for (const t of ['image/gif', 'image/png', 'image/svg+xml', 'text/html', 'application/octet-stream', '']) ok(`presign: type "${t}" -> 400`, (await P(A.token, { ...good, content_type: t })).s === 400);
  ok('presign: 4 MB + 1 byte -> 400', (await P(A.token, { ...good, size_bytes: 4 * 1024 * 1024 + 1 })).s === 400);
  ok('presign: 0, negative, decimal and text sizes -> 400', (await Promise.all([0, -5, 1.5, 'big', null].map((n) => P(A.token, { ...good, size_bytes: n })))).every((r) => r.s === 400));
  ok('presign: preview over 300 KB -> 400', (await P(A.token, { ...good, thumb_content_type: 'image/webp', thumb_size_bytes: 300 * 1024 + 1 })).s === 400);
  ok('presign: preview of the wrong type -> 400', (await P(A.token, { ...good, thumb_content_type: 'image/gif', thumb_size_bytes: 1000 })).s === 400);
  const okPre = await P(A.token, good);
  ok('presign: a valid request is not refused as invalid (200, or 503 when this test server has no R2 set up)', okPre.s === 200 || okPre.s === 503, okPre.s);
  if (okPre.s === 200) ok('presign: the key is under THIS listing\'s folder and the link expires within 5 minutes', okPre.j?.upload?.full?.key?.startsWith(`panoramas/${id}/`) && okPre.j.upload.expires_in <= 300, JSON.stringify(okPre.j));
  // commit: keys that are not this listing's are refused before R2 is even asked
  const C = (token, b) => call('POST', '/panoramas/commit', { token, body: b });
  ok('commit: B for A\'s listing -> 404', (await C(Bb.token, { property_id: id, name: 'Hall', key: `panoramas/${id}/${uuid()}.webp` })).s === 404);
  for (const [why, key] of [['another listing\'s folder', `panoramas/999999/${uuid()}.webp`], ['path traversal', `panoramas/${id}/../1/${uuid()}.webp`], ['a profile photo path', `uploads/${uuid()}.webp`], ['not a uuid', `panoramas/${id}/evil.webp`], ['wrong extension', `panoramas/${id}/${uuid()}.html`], ['a preview file as the main picture', `panoramas/${id}/${uuid()}-thumb.webp`], ['an object, not text', { $ne: 1 }]]) {
    ok(`commit: key from ${why} -> 400`, (await C(A.token, { property_id: id, name: 'Hall', key })).s === 400);
  }
  ok('commit: preview key from a different upload -> 400', (await C(A.token, { property_id: id, name: 'Hall', key: `panoramas/${id}/${uuid()}.webp`, thumb_key: `panoramas/${id}/${uuid()}-thumb.webp` })).s === 400);

  // ---- rate limit on panorama uploads (per account; a throwaway account so nobody else is slowed down)
  const burst = []; for (let i = 0; i < 65; i++) burst.push((await P(Cc.token, { property_id: 999999999, content_type: 'image/webp', size_bytes: 1 })).s);
  ok('panorama upload requests are rate limited (429 after 60 in 10 minutes)', burst.includes(429), `statuses seen: ${[...new Set(burst)].join(',')}`);
  ok('the limit is per account (user B is not affected by C\'s burst)', (await P(Bb.token, good)).s === 404);

  // ---- rooms and hotspots (need DATABASE_URL: rows are inserted directly because uploading needs a real R2 bucket)
  let pg = null; try { if (process.env.DATABASE_URL) pg = new (require('pg').Client)({ connectionString: process.env.DATABASE_URL }); } catch {}
  if (!pg) console.log('SKIP  room/hotspot, public tour and cascade checks (set DATABASE_URL to the throwaway database to run them)');
  else {
    await pg.connect();
    const mkScene = async (name, start, sort) => (await pg.query("INSERT INTO panorama_scenes(property_id,name,sort_order,is_start,object_key,thumb_key,width,height,size_bytes) VALUES($1,$2,$3,$4,$5,$6,4096,2048,900000) RETURNING id", [id, name, sort, start, `panoramas/${id}/${uuid()}.webp`, `panoramas/${id}/${uuid()}-thumb.webp`])).rows[0].id;
    const s1 = await mkScene('Living room', true, 0), s2 = await mkScene('Kitchen', false, 1);
    const hs = (await pg.query("INSERT INTO panorama_hotspots(scene_id,target_scene_id,label,yaw,pitch) VALUES($1,$2,'Kitchen',10,0) RETURNING id", [s1, s2])).rows[0].id;
    await call('PUT', `/properties/${id}/plot`, { token: admin, body: plot }); // any write clears the public cache

    // Staff who were given the "edit properties" permission may edit any tour by design (the admin property form uses it), so they are not strangers here.
    for (const [who, token] of strangers.filter(([w]) => w !== 'staff with every permission')) {
      const rs = await Promise.all([
        call('GET', `/panoramas/property/${id}`, { token }), call('PATCH', `/panoramas/scenes/${s1}`, { token, body: { name: 'Hacked' } }), call('DELETE', `/panoramas/scenes/${s1}`, { token }),
        call('POST', `/panoramas/scenes/${s1}/hotspots`, { token, body: { target_scene_id: s2, label: 'x', yaw: 1, pitch: 1 } }), call('PATCH', `/panoramas/hotspots/${hs}`, { token, body: { label: 'x' } }),
        call('DELETE', `/panoramas/hotspots/${hs}`, { token }), call('PUT', `/panoramas/property/${id}/order`, { token, body: { ids: [s2, s1] } }),
      ]);
      ok(`${who}: read, rename, delete rooms, add/edit/delete arrows, reorder -> all 404`, rs.every((r) => r.s === 404), rs.map((r) => r.s).join(','));
    }
    const left = Number((await pg.query('SELECT COUNT(*) AS n FROM panorama_scenes WHERE property_id=$1', [id])).rows[0].n);
    ok('after the attacks both rooms and the arrow are untouched', left === 2 && Number((await pg.query('SELECT COUNT(*) AS n FROM panorama_hotspots WHERE id=$1', [hs])).rows[0].n) === 1);
    ok('an arrow cannot point at a room of another listing', (await call('POST', `/panoramas/scenes/${s1}/hotspots`, { token: A.token, body: { target_scene_id: 1, label: 'x', yaw: 1, pitch: 1 } })).s === 400);
    const ren = await call('PATCH', `/panoramas/scenes/${s2}`, { token: A.token, body: { name: XSS } });
    ok('the owner can rename her own room (script text kept as plain text)', ren.s === 200 && ren.j?.scene?.name === XSS, ren.s);

    // public tour: same visibility as the listing, never any private field
    const pubPaths = [`/properties/${id}`, `/properties/${id}/tour`, `/properties/${id}/plot`, '/properties?limit=100', '/properties/facets'];
    for (const [who, token] of [['anonymous', undefined], ['user B', Bb.token], ['the owner', A.token], ['staff', staffAll], ['admin', admin]]) {
      for (const pth of pubPaths) { const r = await call('GET', pth, { token }); ok(`${who} GET ${pth.replace(String(id), ':id').split('?')[0]} leaks no owner or storage fields`, r.s === 200 && leaksOf(r.raw).length === 0, `${r.s} ${leaksOf(r.raw).join(',')}`); }
    }
    const tour = await call('GET', `/properties/${id}/tour`);
    ok('public tour lists both rooms with the arrow, in order', tour.j?.scenes?.length === 2 && tour.j.scenes[0].is_start === true && tour.j.scenes[0].hotspots?.[0]?.label === 'Kitchen', tour.raw.slice(0, 200));
    ok('public tour shows only picture links, sizes and arrows (no keys, no byte counts)', !/object_key|thumb_key|size_bytes|property_id/.test(tour.raw));
    ok('the script text in a room name stays a plain JSON string', tour.j?.scenes?.[1]?.name === XSS);
    ok('the listing says has_tour: true; one without rooms says false', (await call('GET', `/properties/${id}`)).j?.has_tour === true && (await call('GET', `/properties/${edge.j?.id}`)).j?.has_tour === false);
    ok('a listing without rooms has no tour -> 404', (await call('GET', `/properties/${edge.j?.id}/tour`)).s === 404);
    ok('tour of a bad id -> 404', (await call('GET', '/properties/abc/tour')).s === 404);
    await call('PATCH', `/properties/${id}/status`, { token: admin, body: { listing_status: 'unpublished' } });
    ok('while unpublished, the tour is hidden from the public and from other users (404)', (await call('GET', `/properties/${id}/tour`)).s === 404 && (await call('GET', `/properties/${id}/tour`, { token: Bb.token })).s === 404);
    ok('...but the owner still sees it', (await call('GET', `/properties/${id}/tour`, { token: A.token })).s === 200);
    await call('PATCH', `/properties/${id}/status`, { token: admin, body: { listing_status: 'published' } });

    // deleting the listing removes the owner row, the plot, the rooms and the arrows
    const before = (await pg.query('SELECT (SELECT COUNT(*) FROM listing_owners WHERE property_id=$1) AS o, (SELECT COUNT(*) FROM property_plots WHERE property_id=$1) AS p, (SELECT COUNT(*) FROM panorama_scenes WHERE property_id=$1) AS s', [id])).rows[0];
    ok('before deleting: owner row, plot and 2 rooms exist', Number(before.o) === 1 && Number(before.p) === 1 && Number(before.s) === 2, JSON.stringify(before));
    ok('the owner deletes her listing', (await call('DELETE', `/listings/${id}`, { token: A.token })).s === 200);
    const gone = (await pg.query('SELECT (SELECT COUNT(*) FROM listing_owners WHERE property_id=$1) AS o, (SELECT COUNT(*) FROM property_plots WHERE property_id=$1) AS p, (SELECT COUNT(*) FROM panorama_scenes WHERE property_id=$1) AS s, (SELECT COUNT(*) FROM panorama_hotspots WHERE id=$2) AS h', [id, hs])).rows[0];
    ok('after deleting: owner row, plot, rooms and arrows are all gone', Number(gone.o) + Number(gone.p) + Number(gone.s) + Number(gone.h) === 0, JSON.stringify(gone));
    ok('...and the listing and its tour are gone publicly', (await call('GET', `/properties/${id}`)).s === 404 && (await call('GET', `/properties/${id}/tour`)).s === 404);
    await pg.end();
  }
  // R2 files: removing objects needs a real bucket, so this one is a source check (the offline test panoramas.unit.test.js covers deleting a room)
  const lsrc = fs.readFileSync(nodePath.join(__dirname, '..', 'src', 'routes', 'listings.js'), 'utf8');
  ok('source check: deleting a listing collects the photo AND panorama file keys and removes them from R2', /sceneKeys\(client, req\.params\.id\)/.test(lsrc) && /await deleteObjects\(keys\)/.test(lsrc));

  // ---- cleanup of what is left
  for (const [token, ids] of [[Cc.token, [edge.j?.id, xss.j?.id]]]) for (const x of ids) if (x) await call('DELETE', `/listings/${x}`, { token });
  if (!pg) await call('DELETE', `/listings/${id}`, { token: A.token });
}

(async () => {
  await accessControl();
  await fixesAndIsolation();
  await clientListingsAndTours();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
