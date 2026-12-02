/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { Dialog, DialogContent, DialogTitle, useMediaQuery } from '@mui/material';
import { api } from '../../lib/api';
import { useCatalog } from '../../context/CatalogContext';
import { useToast } from '../../context/ToastContext';
import { lakh } from '../../lib/format';
import QuotationForm from './QuotationForm';

/** mode: 'move' (Visited -> Quotation, first quotation) or 'revision' (a new version of the quotation). */
export default function QuotationDialog({ mode, customer, latest, onClose, onSaved }) {
  const toast = useToast();
  const { properties } = useCatalog();
  const full = useMediaQuery((t) => t.breakpoints.down('sm'));
  let initial; let note;
  if (mode === 'revision') initial = { ...latest, negotiation_status: 'Pending', final_agreed_amount: null };
  else {
    const p = properties.find((x) => String(x.id) === String(customer.property_id));
    const v = p ? Math.round(lakh(p.price) * 1e5) : NaN;
    initial = { property_title: customer.property_title || '', base_price: Number.isFinite(v) && v > 0 ? v : '' };
    if (initial.base_price) note = `Filled in from the listing price (${p.price}). Adjust if needed.`;
  }
  const submit = async (body) => {
    if (mode === 'move') await api.post(`/crm/customers/${customer.id}/move-to-quotation`, body);
    else await api.post(`/crm/customers/${customer.id}/quotations`, body);
    toast.success(mode === 'move' ? `${customer.name} moved to Quotation.` : 'New quotation version saved.');
    await onSaved(mode);
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" fullScreen={full}>
      <DialogTitle>{mode === 'move' ? 'Move to Quotation: pricing and negotiation' : 'New quotation version'}</DialogTitle>
      <DialogContent dividers><QuotationForm initial={initial} note={note} submitLabel={mode === 'move' ? 'Save and move to Quotation' : 'Save new version'} onSubmit={submit} onCancel={onClose} /></DialogContent>
    </Dialog>
  );
}
