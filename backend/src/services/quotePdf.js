/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const PDFDocument = require('pdfkit');

const GREEN = '#0f4a38', INK = '#14231c', MUTED = '#5f6f66', LINE = '#dfe5e0';
// The built-in PDF fonts have no rupee glyph, so amounts are written as "Rs.".
const rs = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

/** Renders a quotation to a PDF Buffer. `q` is a quotations row, `c` the customer, `by` the staff member (optional). */
function quotePdf({ q, c, by, company = 'propertiesExperts' }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Quotation Q-${c.id}-${q.version}`, Author: company } });
    const chunks = [];
    doc.on('data', (d) => chunks.push(d)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    const W = doc.page.width - 100;

    doc.rect(0, 0, doc.page.width, 78).fill(GREEN);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(22).text(company, 50, 28);
    doc.font('Helvetica').fontSize(11).text('QUOTATION', 50, 32, { width: W, align: 'right' });

    doc.fillColor(INK).font('Helvetica-Bold').fontSize(13).text(`Quotation Q-${c.id}-${q.version}`, 50, 105);
    doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(`Issued ${day(q.updated_at || q.created_at)}`, 50, 123);

    // prepared for / property
    doc.fillColor(MUTED).fontSize(9).text('PREPARED FOR', 50, 155).text('PROPERTY', 310, 155);
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text(c.name, 50, 169, { width: 240 }).text(q.property_title, 310, 169, { width: 235 });
    doc.font('Helvetica').fontSize(10).fillColor(MUTED);
    const contact = [c.phone, c.email].filter(Boolean).join('\n');
    if (contact) doc.text(contact, 50, 187, { width: 240 });

    // price table
    let y = 250;
    doc.moveTo(50, y).lineTo(50 + W, y).strokeColor(GREEN).lineWidth(1.5).stroke();
    const line = (label, value, { bold = false, color = INK } = {}) => {
      y += 10;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 13 : 11).fillColor(color).text(label, 50, y, { width: W * 0.6 }).text(value, 50, y, { width: W, align: 'right' });
      y += bold ? 22 : 18;
      doc.moveTo(50, y).lineTo(50 + W, y).strokeColor(LINE).lineWidth(0.7).stroke();
    };
    line('Base property value', rs(q.base_price));
    if (Number(q.additional_charges) > 0) line('Additional charges', rs(q.additional_charges));
    if (Number(q.discount) > 0) line('Discount', `- ${rs(q.discount)}`, { color: '#a65d57' });
    line('Final quoted price', rs(q.final_quoted), { bold: true, color: GREEN });
    if (q.customer_offer != null) line('Your offered price', rs(q.customer_offer));
    if (q.negotiation_status === 'Accepted' && q.final_agreed_amount != null) line('Agreed amount', rs(q.final_agreed_amount), { bold: true, color: GREEN });

    y += 16;
    doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(`Status: ${q.negotiation_status}`, 50, y);
    if (by?.name) doc.text(`Prepared by ${by.name}${by.phone ? `, ${by.phone}` : ''}`, 50, y + 15);

    doc.fontSize(9).fillColor(MUTED).text('This quotation is an estimate based on the details above and is subject to final agreement and availability. Prices are in Indian Rupees.', 50, doc.page.height - 90, { width: W, align: 'center' });
    doc.end();
  });
}

module.exports = { quotePdf };
