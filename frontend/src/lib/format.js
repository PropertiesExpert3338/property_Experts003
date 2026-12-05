/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
export const num = (s) => Number(String(s).replace(/,/g, ''));
// "₹2.85 Cr" -> 285, "₹48 Lac" -> 48 (value in lakh)
export const lakh = (s) => { const n = parseFloat(String(s).replace(/[^\d.]/g, '')); return /cr/i.test(s) ? n * 100 : n; };
export const perSqft = (p) => {
  const area = num(p.area), value = lakh(p.price);
  return area > 0 && value > 0 ? Math.round((value * 1e5) / area).toLocaleString('en-IN') : null;
};
export const cityOf = (p) => (p.city || p.location.split(',')[0]).trim();
export const BUDGETS = [
  { id: 'any', label: 'Any budget', min: 0, max: Infinity },
  { id: 'u1', label: 'Under ₹1 Cr', min: 0, max: 100 },
  { id: '1-2', label: '₹1 – 2 Cr', min: 100, max: 200 },
  { id: '2-4', label: '₹2 – 4 Cr', min: 200, max: 400 },
  { id: '4+', label: 'Above ₹4 Cr', min: 400, max: Infinity },
];

// API row -> the shape the listing and detail components use
export const fromApi = (r) => ({
  id: Number(r.id),
  title: r.title,
  type: r.property_type,
  mainType: r.property_main_type || '',
  subtype: r.property_subtype || r.property_type || '',
  city: r.city || '',
  location: [r.city, r.state].filter(Boolean).join(', '),
  price: r.price_label,
  bedrooms: r.bedrooms ?? '–',
  bathrooms: r.bathrooms ?? '–',
  area: r.area_sqft != null ? Number(r.area_sqft).toLocaleString('en-IN') : '–',
  status: r.status || '',
  tag: r.tag || (r.featured ? 'Featured' : 'Listing'),
  description: r.description || '',
  featured: !!r.featured,
  hasTour: !!r.has_tour,
  images: (r.images || []).map((i) => i.url),
});
