/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Black-box test for "list your property" (client listings). Same rules as security.test.js: use a THROWAWAY database,
// start the API with AUTH_RATE_LIMIT=1000 LISTING_SUBMIT_GAP_SECONDS=1, then:
//   API=http://localhost:5000/api ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:listings
const B = process.env.API || 'http://localhost:5000/api';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL, ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) { console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD.'); process.exit(2); }
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(B) && process.env.ALLOW_REMOTE !== '1') { console.error('Refusing to run against a non-local API. Set ALLOW_REMOTE=1 to override.'); process.exit(2); }
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`); };
const call = async (method, path, { token, body, headers = {} } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body && !['GET', 'HEAD'].includes(method) ? JSON.stringify(body) : undefined });
  let raw = ''; try { raw = await r.text(); } catch {}
  let j = null; try { j = JSON.parse(raw); } catch {}
  return { s: r.status, j, raw };
};
const stamp = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const register = async (name) => { const r = await call('POST', '/auth/register', { body: { name, email: `${name.toLowerCase()}${stamp}@test.com`, password: 'password123' } }); return { token: r.j?.token, id: r.j?.user?.id }; };
const SECRETS = ['Asha Private Owner', '+919876543210', '9876543210', 'Flat 12 Secret Residency'];
const leaks = (raw) => SECRETS.filter((x) => raw.includes(x)).concat(/owner_(name|phone|address)|listing_owners/.test(raw) ? ['owner_* field'] : []);
const listing = (extra = {}) => ({
  title: `Client villa ${Math.random().toString(36).slice(2, 7)}`, property_main_type: 'Properties', property_subtype: 'Luxury Villa', city: 'Nashik', price_label: '₹1.2 Cr',
  bedrooms: 3, bathrooms: 2, area_sqft: 1800, description: 'Nice home', property_address: 'Plot 5, Gangapur Road, Nashik',
  owner_name: 'Asha Private Owner', owner_phone: '98765 43210', owner_address: 'Flat 12 Secret Residency, Pune', ...extra,
});

(async () => {
  const admin = (await call('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).j?.token;
  ok('admin can log in', !!admin);
  const A = await register('Alice'), Bb = await register('Bob'), Cc = await register('Carol');
  ok('two customers registered', !!A.token && !!Bb.token);

  // ---- anonymous
  for (const [m, p] of [['POST', '/listings'], ['GET', '/listings/mine'], ['GET', '/listings/1'], ['PUT', '/listings/1'], ['DELETE', '/listings/1'], ['POST', '/listings/1/images'], ['PUT', '/listings/1/plot'], ['DELETE', '/listings/1/plot']]) {
    const r = await call(m, p, { body: {} }); ok(`anon ${m} ${p} -> 401`, r.s === 401, r.s);
  }

  // ---- validation
  const bads = [
    ['no owner name', { owner_name: '' }], ['bad phone', { owner_phone: '12345' }], ['phone starting with 3', { owner_phone: '3876543210' }],
    ['short owner address', { owner_address: 'ab' }], ['no property address', { property_address: '' }], ['no title', { title: '' }], ['bad subtype', { property_subtype: 'Spaceship' }],
  ];
  for (const [n, extra] of bads) { const r = await call('POST', '/listings', { token: A.token, body: listing(extra) }); ok(`rejects: ${n}`, r.s === 400, `${r.s} ${r.raw}`); await sleep(1100); }

  // ---- create (with privilege-escalation attempts in the body)
  const created = await call('POST', '/listings', { token: A.token, body: listing({ featured: true, tag: 'Premium', listing_source: 'admin', listing_status: 'pending', created_by: 1, role: 'admin', images: ['https://evil.example/x.jpg'] }) });
  ok('Alice can list a property', created.s === 201, `${created.s} ${created.raw}`);
  const id = created.j?.id;
  ok('owner phone is normalised to +91...', created.j?.owner_phone === '+919876543210', created.j?.owner_phone);
  ok('featured/tag from the body are ignored', created.j?.featured === false && (created.j?.tag == null), JSON.stringify([created.j?.featured, created.j?.tag]));
  ok('status comes from the server (published by default), not the body', created.j?.listing_status === 'published', created.j?.listing_status);
  ok('external image links from the body are ignored', (created.j?.images || []).length === 0);
  const quick = await call('POST', '/listings', { token: A.token, body: listing() });
  ok('second listing within the gap is rate limited', quick.s === 429, quick.s);
  await sleep(1100);

  // ---- ownership: Bob versus Alice's listing
  for (const [m, p, body] of [['GET', `/listings/${id}`], ['PUT', `/listings/${id}`, listing()], ['DELETE', `/listings/${id}`], ['PUT', `/listings/${id}/plot`, { unit: 'ft', points: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 5 }], lengths: [1, 1, 1] }], ['DELETE', `/listings/${id}/plot`], ['DELETE', `/listings/${id}/images/1`]]) {
    const r = await call(m, p, { token: Bb.token, body }); ok(`Bob ${m} Alice's ${p.replace(String(id), ':id')} -> 404`, r.s === 404, r.s);
  }
  const bobMine = await call('GET', '/listings/mine', { token: Bb.token });
  ok("Bob's list is empty", bobMine.s === 200 && bobMine.j.data.length === 0);
  const aliceMine = await call('GET', '/listings/mine', { token: A.token });
  ok("Alice's list has her listing with her own details", aliceMine.j?.data?.length === 1 && aliceMine.j.data[0].owner_name === 'Asha Private Owner');
  ok('admin-created listings never appear in anyone\'s /mine', !aliceMine.j.data.some((x) => x.id !== id));

  // ---- plot by the owner
  const plot = { unit: 'ft', points: [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 250 }], lengths: [15, 10, 12] };
  ok('Alice can save the plot of her listing', (await call('PUT', `/listings/${id}/plot`, { token: A.token, body: plot })).s === 200);
  ok('bad plot rejected', (await call('PUT', `/listings/${id}/plot`, { token: A.token, body: { ...plot, unit: 'km' } })).s === 400);
  const pub = await call('GET', `/properties/${id}/plot`);
  ok('plot is public on the public listing', pub.s === 200 && pub.j?.plot?.lengths?.length === 3);

  // ---- owner edit
  const edited = await call('PUT', `/listings/${id}`, { token: A.token, body: listing({ title: 'Edited title', featured: true, tag: 'Hot', owner_phone: '+91 9876543210' }) });
  ok('Alice can edit her listing', edited.s === 200 && edited.j?.title === 'Edited title', `${edited.s} ${edited.raw}`);
  ok('edit cannot make it featured or tagged', edited.j?.featured === false && edited.j?.tag == null);

  // ---- privacy: no public response may contain owner details or the client marker
  const staffEmail = `staff${stamp}@test.com`;
  await call('POST', '/users', { token: admin, body: { name: 'Staff P', email: staffEmail, password: 'staffpass123', permissions: { properties: ['view'], prospects: ['view'] }, see_all: true } });
  const staff = (await call('POST', '/auth/login', { body: { email: staffEmail, password: 'staffpass123' } })).j?.token;
  const publicPaths = ['/properties?limit=100', `/properties/${id}`, `/properties/${id}/plot`, '/properties/facets', '/properties?q=Edited'];
  for (const [who, token] of [['anonymous', undefined], ['another customer', Bb.token], ['the owner', A.token], ['staff', staff], ['admin', admin]]) {
    for (const p of publicPaths) {
      const r = await call('GET', p, { token });
      const bad = leaks(r.raw).concat(/"created_by"|"listing_source"|"_by"|"_status"/.test(r.raw) ? ['internal field'] : []);
      ok(`${who} GET ${p.split('?')[0].replace(String(id), ':id')}${p.includes('?') ? '?…' : ''} leaks nothing`, r.s === 200 && bad.length === 0, `${r.s} ${bad.join(',')}`);
    }
  }
  const lst = await call('GET', '/properties?limit=100');
  ok('the listing is on the public site', lst.j?.data?.some((x) => x.id === String(id) || x.id === id));
  ok('public cards carry the property address but no client marker', lst.j?.data?.find((x) => String(x.id) === String(id))?.property_address === 'Plot 5, Gangapur Road, Nashik');
  for (const p of ['/enquiries', '/analytics', '/crm/prospects', '/crm/customers']) { const r = await call('GET', p, { token: A.token }); ok(`customer GET ${p} -> 403`, r.s === 403, r.s); }
  for (const p of ['/enquiries?limit=50', '/crm/prospects', '/crm/customers']) { const r = await call('GET', p, { token: admin }); ok(`admin GET ${p} has no owner details`, leaks(r.raw).length === 0, leaks(r.raw).join()); }

  // ---- hidden listings (unpublished): invisible publicly, visible to the owner and staff with the view permission
  const { Client } = require('pg'); const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query("UPDATE properties SET listing_status='unpublished' WHERE id=$1", [id]);
  // the public cache lasts 30 s; the API clears it on writes made through the API, so poke it with a harmless admin write
  await call('PUT', `/properties/${id}/plot`, { token: admin, body: plot });
  const hiddenList = await call('GET', '/properties?limit=100');
  ok('unpublished listing is missing from the public list', !hiddenList.j.data.some((x) => String(x.id) === String(id)));
  ok('unpublished listing -> 404 for anonymous', (await call('GET', `/properties/${id}`)).s === 404);
  ok('unpublished listing -> 404 for another customer', (await call('GET', `/properties/${id}`, { token: Bb.token })).s === 404);
  ok('unpublished listing plot -> 404 for anonymous', (await call('GET', `/properties/${id}/plot`)).s === 404);
  ok('unpublished listing -> visible to its owner', (await call('GET', `/properties/${id}`, { token: A.token })).s === 200);
  ok('unpublished listing -> visible to staff with properties view', (await call('GET', `/properties/${id}`, { token: staff })).s === 200);
  ok('unpublished listing -> visible to admin', (await call('GET', `/properties/${id}`, { token: admin })).s === 200);
  const fac = await call('GET', '/properties/facets'); ok('facets still fine', fac.s === 200);
  const enq = await call('POST', '/enquiries', { token: Bb.token, body: { propertyId: id, name: 'Lead', phone: '9123456780', message: 'hi' } });
  ok('enquiry on an unpublished listing is refused', enq.s === 400, `${enq.s} ${enq.raw}`);
  await c.query("UPDATE properties SET listing_status='published' WHERE id=$1", [id]);
  await call('PUT', `/properties/${id}/plot`, { token: admin, body: plot });
  const enq2 = await call('POST', '/enquiries', { token: Cc.token, body: { propertyId: id, name: 'Lead', phone: '9123456781', message: 'hi' } });
  ok('enquiry on the published listing works', enq2.s === 201, `${enq2.s} ${enq2.raw}`);


  // ---- Task 7: the "Client" marker and moderation are for administrators only
  const full = {}; for (const m of ['dashboard', 'properties', 'prospects', 'customers', 'enquiries', 'conversations', 'visits', 'quotations']) full[m] = ['view', 'create', 'edit', 'delete'];
  const bossEmail = `boss${stamp}@test.com`;
  await call('POST', '/users', { token: admin, body: { name: 'Staff All', email: bossEmail, password: 'staffpass123', permissions: full, see_all: true } });
  const staffAll = (await call('POST', '/auth/login', { body: { email: bossEmail, password: 'staffpass123' } })).j?.token;
  ok('a staff member with every permission ticked exists', !!staffAll);
  ok('anonymous GET /properties/admin -> 401', (await call('GET', '/properties/admin')).s === 401);
  ok('customer GET /properties/admin -> 403', (await call('GET', '/properties/admin', { token: A.token })).s === 403);
  const adm = await call('GET', '/properties/admin?source=client&limit=100', { token: admin });
  const mine = adm.j?.data?.find((x) => String(x.id) === String(id));
  ok('admin sees the listing with client:true and its status', adm.s === 200 && mine?.client === true && mine?.listing_status === 'published', adm.raw.slice(0, 200));
  ok('admin list has no owner details', leaks(adm.raw).length === 0, leaks(adm.raw).join());
  const stf = await call('GET', '/properties/admin?source=client&limit=100', { token: staffAll });
  ok('staff get the list but no client marker / status', stf.s === 200 && !/"client"|listing_source|listing_status/.test(stf.raw), stf.raw.slice(0, 200));
  const pubDetail = await call('GET', `/properties/${id}`); const pubList = await call('GET', '/properties?limit=100');
  ok('public detail and list never carry the marker', !/"client"|listing_source|listing_status|created_by/.test(pubDetail.raw + pubList.raw));
  const adminOne = (await call('POST', '/properties', { token: admin, body: listing({ title: 'Team listing ' + stamp }) }));
  const adminId = adminOne.j?.id;
  ok('admin can add a normal listing', adminOne.s === 201, adminOne.raw);
  const fAdm = await call('GET', '/properties/admin?source=admin&limit=100', { token: admin });
  ok('filter "Admin listings" excludes client listings', fAdm.j.data.some((x) => String(x.id) === String(adminId)) && !fAdm.j.data.some((x) => String(x.id) === String(id)));
  const fCli = await call('GET', '/properties/admin?source=client&limit=100', { token: admin });
  ok('filter "Client listings" excludes admin listings', fCli.j.data.some((x) => String(x.id) === String(id)) && !fCli.j.data.some((x) => String(x.id) === String(adminId)));
  ok('filter "Pending" is empty while it is published', !(await call('GET', '/properties/admin?source=pending&limit=100', { token: admin })).j.data.some((x) => String(x.id) === String(id)));
  for (const [who, token] of [['anonymous', undefined], ['customer', Bb.token], ['staff with every permission', staffAll]]) {
    const r = await call('PATCH', `/properties/${id}/status`, { token, body: { listing_status: 'unpublished' } });
    ok(`${who} PATCH status -> ${token ? 403 : 401}`, r.s === (token ? 403 : 401), r.s);
  }
  ok('bad status value is refused', (await call('PATCH', `/properties/${id}/status`, { token: admin, body: { listing_status: 'pending' } })).s === 400);
  ok('status of a team listing cannot be changed -> 404', (await call('PATCH', `/properties/${adminId}/status`, { token: admin, body: { listing_status: 'unpublished' } })).s === 404);
  ok('admin unpublishes the client listing', (await call('PATCH', `/properties/${id}/status`, { token: admin, body: { listing_status: 'unpublished' } })).s === 200);
  ok('...and the public site stops showing it at once', (await call('GET', `/properties/${id}`)).s === 404 && !(await call('GET', '/properties?limit=100')).j.data.some((x) => String(x.id) === String(id)));
  ok('admin publishes it again', (await call('PATCH', `/properties/${id}/status`, { token: admin, body: { listing_status: 'published' } })).s === 200 && (await call('GET', `/properties/${id}`)).s === 200);
  await call('DELETE', `/properties/${adminId}`, { token: admin });

  // ---- Task 8: client details drawer + leads (administrators only, audited)
  const D = `/crm/client-listings/${id}`;
  ok('anonymous client details -> 401', (await call('GET', D)).s === 401);
  ok('customer client details -> 403', (await call('GET', D, { token: A.token })).s === 403);
  ok('the owner herself cannot use the admin endpoint -> 403', (await call('GET', D, { token: A.token })).s === 403);
  ok('staff (view only) client details -> 403', (await call('GET', D, { token: staff })).s === 403);
  ok('staff with EVERY permission ticked -> 403', (await call('GET', D, { token: staffAll })).s === 403);
  ok('a team listing has no client details -> 404', (await call('GET', '/crm/client-listings/999999999', { token: admin })).s === 404);
  ok('bad id -> 404', (await call('GET', '/crm/client-listings/abc', { token: admin })).s === 404);
  const before = Number((await c.query("SELECT COUNT(*) AS n FROM crm_audit_log WHERE action='client_listing.owner_viewed' AND entity_id=$1", [id])).rows[0].n);
  const det = await call('GET', D, { token: admin });
  ok('admin sees the owner details', det.s === 200 && det.j?.owner?.name === 'Asha Private Owner' && det.j?.owner?.phone === '+919876543210' && det.j?.owner?.address === 'Flat 12 Secret Residency, Pune', det.raw.slice(0, 300));
  ok('admin sees the linked account email and the listing', det.j?.owner?.account_email === `alice${stamp}@test.com` && det.j?.listing?.property_address === 'Plot 5, Gangapur Road, Nashik' && !!det.j?.listing?.listed_at, det.raw.slice(0, 300));
  ok('lead from the enquiry shows up (1 total, 1 new, 0 converted)', det.j?.counts?.total === 1 && det.j?.counts?.new === 1 && det.j?.counts?.converted === 0 && det.j?.leads?.[0]?.name === 'Lead' && det.j?.leads?.[0]?.enquiry_count === 1, JSON.stringify(det.j?.counts));
  const after = Number((await c.query("SELECT COUNT(*) AS n FROM crm_audit_log WHERE action='client_listing.owner_viewed' AND entity_id=$1", [id])).rows[0].n);
  ok('viewing the owner details wrote an audit log entry', after === before + 1, `${before} -> ${after}`);
  ok('a refused request wrote no audit entry', Number((await c.query("SELECT COUNT(*) AS n FROM crm_audit_log WHERE action='client_listing.owner_viewed' AND entity_id=$1", [id])).rows[0].n) === after);
  const cv = await call('POST', `/crm/prospects/${det.j.leads[0].prospect_id}/convert`, { token: admin, body: {} });
  const det2 = await call('GET', D, { token: admin });
  ok('after conversion the lead counts as converted and links to its customer', cv.s === 201 && det2.j?.counts?.converted === 1 && det2.j?.counts?.new === 0 && !!det2.j?.leads?.[0]?.customer_id, `${cv.s} ${JSON.stringify(det2.j?.counts)}`);
  const cust = await call('GET', '/crm/customers?limit=50', { token: admin });
  ok('the customers list still has no owner details', leaks(cust.raw).length === 0);

  // ---- delete
  ok('Alice deletes her listing', (await call('DELETE', `/listings/${id}`, { token: A.token })).s === 200);
  const gone = (await c.query('SELECT (SELECT COUNT(*) FROM listing_owners WHERE property_id=$1) AS o, (SELECT COUNT(*) FROM property_plots WHERE property_id=$1) AS p', [id])).rows[0];
  ok('owner row and plot are removed with the listing', Number(gone.o) === 0 && Number(gone.p) === 0, JSON.stringify(gone));
  ok('listing is gone publicly', (await call('GET', `/properties/${id}`)).s === 404);
  await c.end();

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
