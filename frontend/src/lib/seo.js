/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
export const SITE_ORIGIN = 'https://propertiesexperts.in';

const slugPart = (value) => String(value || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '') || 'property';

export const propertyPath = (property) =>
  `/property/${slugPart(property.title)}-in-${slugPart(property.city)}-${property.id}`;

export const propertyIdFromSlug = (slug) => {
  const match = String(slug || '').match(/(?:^|-)(\d+)$/);
  return match ? match[1] : null;
};

const setMeta = (key, value, attribute = 'name') => {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!value) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', value);
};

export function setSeoMetadata({
  title,
  description,
  canonicalPath,
  robots = 'index,follow',
  image,
  type = 'website',
  schema,
}) {
  const searchDescription = String(description || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  document.title = title;
  setMeta('description', searchDescription);
  setMeta('robots', robots);
  setMeta('og:site_name', 'propertiesExperts', 'property');
  setMeta('og:type', type, 'property');
  setMeta('og:title', title, 'property');
  setMeta('og:description', searchDescription, 'property');
  setMeta('twitter:card', image ? 'summary_large_image' : 'summary');
  setMeta('twitter:title', title);
  setMeta('twitter:description', searchDescription);

  const canonical = canonicalPath ? new URL(canonicalPath, SITE_ORIGIN).href : null;
  setMeta('og:url', canonical, 'property');
  let canonicalLink = document.head.querySelector('link[rel="canonical"]');
  if (canonical) {
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonical;
  } else {
    canonicalLink?.remove();
  }

  const imageUrl = image ? new URL(image, SITE_ORIGIN).href : null;
  setMeta('og:image', imageUrl, 'property');
  setMeta('og:image:alt', imageUrl ? title : null, 'property');
  setMeta('twitter:image', imageUrl);

  document.head.querySelector('script[data-seo-jsonld]')?.remove();
  if (schema) {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.seoJsonld = 'true';
    script.textContent = JSON.stringify(schema).replace(/</g, '\\u003c');
    document.head.appendChild(script);
  }
}
