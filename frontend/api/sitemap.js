/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { propertyPath, SITE_ORIGIN } from '../src/lib/seo.js';

const PAGE_SIZE = 100;
const MAX_URLS = 50000;

const escapeXml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

async function fetchListings(offset) {
  const apiBase = process.env.VITE_API_URL || process.env.API_URL;
  if (!apiBase) throw new Error('VITE_API_URL or API_URL must be configured for sitemap generation.');

  const endpoint = new URL(`${apiBase.replace(/\/+$/, '')}/properties`);
  endpoint.searchParams.set('limit', String(PAGE_SIZE));
  endpoint.searchParams.set('offset', String(offset));
  const response = await fetch(endpoint, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Property API returned HTTP ${response.status} while building the sitemap.`);

  const result = await response.json();
  if (!Array.isArray(result.data) || !Number.isInteger(result.total) || result.total < 0) {
    throw new Error('Property API returned an invalid sitemap listing page.');
  }
  return result;
}

export default async function sitemap(_request, response) {
  try {
    const firstPage = await fetchListings(0);
    if (firstPage.total + 2 > MAX_URLS) throw new Error(`Sitemap limit of ${MAX_URLS} URLs exceeded.`);

    const listings = [...firstPage.data];
    const pageSize = Number(firstPage.limit) || PAGE_SIZE;
    for (let offset = pageSize; offset < firstPage.total; offset += pageSize) {
      const page = await fetchListings(offset);
      listings.push(...page.data);
    }

    const paths = [
      '/',
      '/contact',
      ...listings
        .filter((listing) => listing.is_demo === false && /^\d+$/.test(String(listing.id)))
        .map((listing) => propertyPath(listing)),
    ];
    const body = paths.map((path) => `<url><loc>${escapeXml(new URL(path, SITE_ORIGIN).href)}</loc></url>`).join('');
    const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;

    response
      .status(200)
      .setHeader('Content-Type', 'application/xml; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600')
      .send(xml);
  } catch (error) {
    console.error('Sitemap generation failed:', error);
    response.status(502).setHeader('Cache-Control', 'no-store').send('Sitemap is temporarily unavailable.');
  }
}
