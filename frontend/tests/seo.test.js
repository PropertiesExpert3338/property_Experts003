import test from 'node:test';
import assert from 'node:assert/strict';
import { propertyIdFromSlug, propertyPath } from '../src/lib/seo.js';
import sitemap from '../api/sitemap.js';

test('property paths use readable slugs and retain numeric IDs', () => {
  assert.equal(
    propertyPath({ title: '2 BHK Apartment for Sale!', city: 'Nashik', id: 12 }),
    '/property/2-bhk-apartment-for-sale-in-nashik-12',
  );
});

test('property route IDs work for old numeric links and new slugs', () => {
  assert.equal(propertyIdFromSlug('12'), '12');
  assert.equal(propertyIdFromSlug('2-bhk-apartment-in-nashik-12'), '12');
  assert.equal(propertyIdFromSlug('not-a-property'), null);
});

test('sitemap includes only published non-demo property paths', async () => {
  const previousApiUrl = process.env.VITE_API_URL;
  const previousFallbackUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  delete process.env.VITE_API_URL;
  process.env.API_URL = 'https://api.example.test/api';
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).pathname, '/api/properties');
    return {
      ok: true,
      json: async () => ({
        data: [
          { id: 12, title: 'Nashik Flat', city: 'Nashik', is_demo: false },
          { id: 13, title: 'Example Demo', city: 'Pune', is_demo: true },
        ],
        total: 2,
        limit: 100,
      }),
    };
  };
  const result = {
    headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; return this; },
    send(body) { this.body = body; return this; },
  };

  try {
    await sitemap({}, result);
    assert.equal(result.statusCode, 200);
    assert.match(result.headers['Content-Type'], /application\/xml/);
    assert.match(result.body, /https:\/\/propertiesexperts\.in\/property\/nashik-flat-in-nashik-12/);
    assert.doesNotMatch(result.body, /example-demo/);
    assert.match(result.body, /https:\/\/propertiesexperts\.in\/contact/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.VITE_API_URL;
    else process.env.VITE_API_URL = previousApiUrl;
    if (previousFallbackUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousFallbackUrl;
  }
});
