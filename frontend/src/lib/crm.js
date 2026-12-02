/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
export const STAGES = [
  { id: 'conversation', label: 'Conversation' },
  { id: 'visited', label: 'Visited' },
  { id: 'quotation', label: 'Quotation' },
];
export const stageIndex = (id) => Math.max(STAGES.findIndex((s) => s.id === id), 0);
export const stageLabel = (id) => STAGES[stageIndex(id)].label;

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export const inr = (n) => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '–' : money.format(Number(n)));
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const n0 = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

// Final Quoted = Base + Additional − Discount.  Difference = Final Quoted − Customer Offer (not profit).
export function calcQuote({ base, extra, discount, offer }) {
  const b = n0(base), e = n0(extra), d = n0(discount);
  const final = r2(b + e - d);
  const hasOffer = offer !== '' && offer != null && Number.isFinite(parseFloat(offer));
  return { base: b, extra: e, discount: d, final, offer: hasOffer ? parseFloat(offer) : null, diff: hasOffer ? r2(final - parseFloat(offer)) : null };
}

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–');
// 'YYYY-MM-DD' from the API is a calendar date, so build it as a local date (no time-zone shift).
export const fmtYMD = (s) => { if (!s) return '–'; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
export const fmtHM = (s) => { if (!s) return '–'; const [h, m] = s.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); };
export const toLocalInput = (d = new Date()) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
// keeps digits and a single dot, at most 2 decimals
export const cleanMoney = (s) => { const t = String(s).replace(/[^\d.]/g, ''); const [a, ...rest] = t.split('.'); return rest.length ? `${a.slice(0, 12)}.${rest.join('').slice(0, 2)}` : a.slice(0, 12); };
export const pad = (id) => String(id).padStart(4, '0');
