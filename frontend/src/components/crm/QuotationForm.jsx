/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useMemo, useState } from 'react';
import { Alert, Autocomplete, Box, Button, InputAdornment, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { errMsg } from '../../lib/api';
import { useCatalog } from '../../context/CatalogContext';
import { calcQuote, cleanMoney, inr } from '../../lib/crm';

const s = (v) => (v === null || v === undefined ? '' : String(v));

function Money({ label, value, onChange, error, required, hint }) {
  return (
    <TextField size="small" label={label} value={value} onChange={(e) => onChange(cleanMoney(e.target.value))} required={required} error={!!error}
      helperText={error || (value !== '' && Number.isFinite(parseFloat(value)) ? inr(parseFloat(value)) : hint || ' ')} inputProps={{ inputMode: 'decimal' }}
      InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
  );
}

const Tile = ({ k, v, strong, tone }) => (
  <Box sx={{ border: '1px solid', borderColor: strong ? '#2563eb' : 'divider', bgcolor: strong ? '#f3f7ff' : '#fafbfc', borderRadius: '8px', p: 1.5 }}>
    <Typography variant="caption" color="text.secondary">{k}</Typography>
    <Typography sx={{ fontWeight: strong ? 800 : 700, fontSize: strong ? 18 : 16, color: tone || 'text.primary', wordBreak: 'break-word' }}>{v}</Typography>
  </Box>
);

/** Quotation fields with live calculations. `onSubmit(body)` does the API call; errors it throws are shown here. */
export default function QuotationForm({ initial, submitLabel, onSubmit, onCancel, note }) {
  const { properties } = useCatalog();
  const [f, setF] = useState(() => ({ property: s(initial.property_title), base: s(initial.base_price), extra: s(initial.additional_charges), discount: s(initial.discount), offer: s(initial.customer_offer), status: initial.negotiation_status || 'Pending', notes: s(initial.negotiation_notes), agreed: s(initial.final_agreed_amount) }));
  const [err, setErr] = useState({}); const [fail, setFail] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const calc = useMemo(() => calcQuote({ base: f.base, extra: f.extra, discount: f.discount, offer: f.offer }), [f.base, f.extra, f.discount, f.offer]);
  const match = properties.find((p) => p.title === f.property.trim());

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.property.trim()) er.property = 'Choose or enter the property';
    if (!(calc.base > 0)) er.base = 'Enter the base property value';
    if (calc.final < 0) er.discount = 'Discount can’t be more than base value plus additional charges';
    if (f.status === 'Accepted' && !(parseFloat(f.agreed) >= 0)) er.agreed = 'Enter the final agreed amount';
    setErr(er); setFail('');
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await onSubmit({ property_id: match?.id ?? null, property_title: f.property.trim(), base_price: f.base, additional_charges: f.extra || 0, discount: f.discount || 0, customer_offer: f.offer === '' ? null : f.offer, negotiation_status: f.status, negotiation_notes: f.notes, final_agreed_amount: f.status === 'Accepted' ? f.agreed : null });
    } catch (x) { setFail(errMsg(x)); }
    finally { setBusy(false); }
  };

  return (
    <Box component="form" noValidate onSubmit={submit}>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="overline" color="text.secondary">Property pricing</Typography>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <Autocomplete freeSolo options={properties.map((p) => p.title)} inputValue={f.property} onInputChange={(_, v) => set('property')(v)} renderInput={(p) => <TextField {...p} size="small" label="Property name" required error={!!err.property} helperText={err.property || (match ? `Listing #${match.id}` : 'Not a listed property')} />} />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <Money label="Actual property value (base price)" value={f.base} onChange={set('base')} error={err.base} required hint={note} />
              <Money label="Additional charges" value={f.extra} onChange={set('extra')} />
              <Money label="Discount" value={f.discount} onChange={set('discount')} error={err.discount} />
              <TextField size="small" label="Final quoted value" value={inr(calc.final)} InputProps={{ readOnly: true }} helperText="Base + additional charges − discount" />
            </Box>
          </Stack>
        </Box>

        <Box>
          <Typography variant="overline" color="text.secondary">Customer negotiation</Typography>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, mt: 0.5 }}>
            <Money label="Customer offered price" value={f.offer} onChange={set('offer')} />
            <TextField select size="small" label="Negotiation status" value={f.status} onChange={(e) => set('status')(e.target.value)} helperText=" ">{['Pending', 'Negotiating', 'Accepted', 'Rejected'].map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}</TextField>
            {f.status === 'Accepted' && <Money label="Final agreed amount" value={f.agreed} onChange={set('agreed')} error={err.agreed} required />}
          </Box>
          <TextField size="small" fullWidth multiline minRows={2} label="Negotiation notes" value={f.notes} onChange={(e) => set('notes')(e.target.value)} inputProps={{ maxLength: 3000 }} sx={{ mt: 0.5 }} />
        </Box>

        <Box aria-live="polite">
          <Typography variant="overline" color="text.secondary">Calculations (update as you type)</Typography>
          <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, mt: 0.5 }}>
            <Tile k="Base property value" v={inr(calc.base)} />
            <Tile k="Additional charges" v={inr(calc.extra)} />
            <Tile k="Discount" v={`− ${inr(calc.discount)}`} />
            <Tile k="Final quoted value" v={inr(calc.final)} strong />
            <Tile k="Customer offered value" v={calc.offer === null ? '–' : inr(calc.offer)} />
            <Tile k="Difference (quoted − offered)" v={calc.diff === null ? '–' : inr(calc.diff)} tone={calc.diff === null ? undefined : calc.diff > 0 ? '#b45309' : '#15803d'} />
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>The difference is only the gap between the quote and the offer. It is not company profit; profit needs the acquisition or development cost.</Typography>
        </Box>

        {fail && <Alert severity="error">{fail}</Alert>}
        <Stack direction="row" gap={1.5} justifyContent="flex-end">
          {onCancel && <Button onClick={onCancel} disabled={busy}>Cancel</Button>}
          <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : submitLabel}</Button>
        </Stack>
      </Stack>
    </Box>
  );
}
