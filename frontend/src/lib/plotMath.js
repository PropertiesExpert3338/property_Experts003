/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Geometry + unit helpers for the plot area calculator (no dependencies).

export const LINEAR_UNITS = [
  { id: 'ft', label: 'Feet', short: 'ft', toFeet: 1 },
  { id: 'm', label: 'Meters', short: 'm', toFeet: 3.280839895 },
  { id: 'yd', label: 'Yards', short: 'yd', toFeet: 3 },
];

export const sideLabel = (i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Shoelace (surveyor's) formula
export const polygonArea = (pts) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
};

export const centroid = (pts) => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
});

const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const segCross = (p1, p2, p3, p4) => {
  const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2), d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
};

// True if any two non-adjacent edges cross (a "bow-tie" shape has no meaningful area)
export const selfIntersects = (pts) => {
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
};

/**
 * Area of the plot from the drawn shape + the real side lengths.
 * The drawing gives the shape (angles); a least-squares scale factor maps drawing
 * units to real units so the drawn sides best match the entered lengths.
 * Returns { areaSqFt, perimeterFt, scale, mismatches[] } or null if input incomplete.
 */
export const computePlot = (pts, lengths, unit) => {
  const n = pts.length;
  const L = lengths.map((v) => parseFloat(v));
  if (n < 3 || L.length < n || L.slice(0, n).some((v) => !(v > 0))) return null;
  const d = pts.map((p, i) => dist(p, pts[(i + 1) % n]));
  const s = d.reduce((sum, di, i) => sum + di * L[i], 0) / d.reduce((sum, di) => sum + di * di, 0);
  const toFt = unit.toFeet;
  const areaSqFt = polygonArea(pts) * s * s * toFt * toFt;
  const perimeterFt = L.slice(0, n).reduce((a, b) => a + b, 0) * toFt;
  const mismatches = d.map((di, i) => ({ i, ratio: L[i] / (di * s) })).filter((m) => m.ratio > 1.3 || m.ratio < 1 / 1.3).map((m) => m.i);
  return { areaSqFt, perimeterFt, scale: s, mismatches };
};

// 1 guntha = 1089 sq.ft. (33 x 33 ft); 1 cent = 435.6 sq.ft.
export const areaUnits = (sqft) => {
  const sqm = sqft * 0.09290304;
  return [
    { id: 'sqm', label: 'Square Meters', value: sqm },
    { id: 'sqyd', label: 'Square Yards', value: sqft / 9 },
    { id: 'acres', label: 'Acres', value: sqft / 43560 },
    { id: 'ha', label: 'Hectares', value: sqm / 10000 },
    { id: 'cents', label: 'Cents', value: sqft / 435.6 },
    { id: 'guntha', label: 'Guntha', value: sqft / 1089 },
  ];
};

export const fmt = (n, d = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
