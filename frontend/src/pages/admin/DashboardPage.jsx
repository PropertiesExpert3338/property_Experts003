/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Grid, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import HomeWorkOutlined from '@mui/icons-material/HomeWorkOutlined';
import PersonSearchOutlined from '@mui/icons-material/PersonSearchOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import EventOutlined from '@mui/icons-material/EventOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import EmojiEventsOutlined from '@mui/icons-material/EmojiEventsOutlined';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, ComposedChart, Pie, PieChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../../components/crm/ui';
import { fmtDateTime } from '../../lib/crm';
import { useInView } from '../../lib/useInView';

const COLORS = ['#1f4a3d', '#9a7239', '#4f8a78', '#c9a766', '#2f6f9f', '#a65d57', '#7a8b84'];
const tip = { contentStyle: { borderRadius: 8, border: '1px solid #dfe5e0', fontSize: 13 } };
const tick = { fontSize: 12, fill: '#5d6a63' };

const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : s);
// Compact rupee amounts: 1.2 Cr / 45 L / 12K
const inrShort = (n) => {
  const x = Number(n) || 0;
  if (x >= 1e7) return `₹${(x / 1e7).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (x >= 1e5) return `₹${(x / 1e5).toFixed(2).replace(/\.?0+$/, '')} L`;
  if (x >= 1e3) return `₹${(x / 1e3).toFixed(1).replace(/\.?0+$/, '')}K`;
  return `₹${Math.round(x)}`;
};

const ACTIVITY = {
  'prospect.created': 'New prospect', 'prospect.converted': 'Prospect converted', 'stage.changed': 'Stage changed',
  'visit.created': 'Site visit scheduled', 'quotation.created': 'Quotation created', 'quotation.updated': 'Quotation updated', 'conversation.added': 'Conversation logged', 'customer.assigned': 'Customer reassigned',
};

function Kpi({ icon, label, value, hint, accent }) {
  return (
    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white', p: 2, height: '100%' }}>
      <Stack direction="row" alignItems="center" gap={1} sx={{ color: accent || 'primary.main', mb: 0.75 }}>
        {icon}<Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'text.secondary' }}>{label}</Typography>
      </Stack>
      <Typography variant="h4" component="p" sx={{ lineHeight: 1.1 }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Box>
  );
}

const Empty = ({ children = 'No data for this period yet.' }) => (
  <Box sx={{ height: 260, display: 'grid', placeItems: 'center', color: 'text.secondary', fontSize: 14, textAlign: 'center', px: 2 }}>{children}</Box>
);

function PieCard({ title, data, format = (n) => n }) {
  const items = (data || []).filter((d) => d.value > 0).map((d) => ({ ...d, name: cap(d.name) }));
  const total = items.reduce((s, d) => s + d.value, 0);
  return (
    <Card title={title}>
      {!total ? <Empty /> : (
        <Box sx={{ height: 260 }} role="img" aria-label={`${title}: ${items.map((d) => `${d.name} ${d.value}`).join(', ')}`}>
          <ResponsiveContainer>
            <PieChart>
              <Pie data={items} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="80%" paddingAngle={2} stroke="none">
                {items.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip {...tip} formatter={(v, n) => [`${format(v)} (${Math.round((v / total) * 100)}%)`, n]} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <text x="50%" y="46%" textAnchor="middle" style={{ fontSize: 26, fontFamily: 'Newsreader, Georgia, serif', fill: '#17251f' }}>{total}</text>
              <text x="50%" y="55%" textAnchor="middle" style={{ fontSize: 11, fill: '#5d6a63' }}>total</text>
            </PieChart>
          </ResponsiveContainer>
        </Box>
      )}
    </Card>
  );
}

// A part of the dashboard that is only requested from the server once it is about to scroll into view.
function LazyGroup({ name, ready, load, height, children }) {
  const [ref, near] = useInView('400px');
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!near || ready) return;
    setErr('');
    load(name).catch((e) => setErr(errMsg(e, 'Could not load this section.')));
  }, [near, ready, load, name, tries]);
  return (
    <>
      <Grid item xs={12} sx={{ py: '0 !important' }}><Box ref={ref} sx={{ height: 1 }} /></Grid>
      {ready ? children() : (
        <Grid item xs={12}>
          <Box sx={{ minHeight: height, display: 'grid', placeItems: 'center', border: '1px dashed', borderColor: 'divider', borderRadius: '10px', bgcolor: 'white' }}>
            {err ? <Stack alignItems="center" gap={1}><Typography color="error">{err}</Typography><Button onClick={() => setTries((n) => n + 1)}>Try again</Button></Stack>
              : near ? <CircularProgress size={28} aria-label={`Loading ${name}`} /> : <Typography variant="body2" color="text.secondary">Loads as you scroll</Typography>}
          </Box>
        </Grid>
      )}
    </>
  );
}

export default function DashboardPage() {
  const { user, isAdmin, can } = useAuth();
  const [months, setMonths] = useState(6);
  const [staffId, setStaffId] = useState('');      // administrators can focus on one staff member
  const [staffList, setStaffList] = useState([]);
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const paramsKey = `${months}|${staffId}`;
  const keyRef = useRef(paramsKey); keyRef.current = paramsKey;
  const query = useCallback((section) => ({ params: { months, section, ...(staffId ? { staff: staffId } : {}) } }), [months, staffId]);

  // The top of the page (cards + monthly chart) loads first; every other section is fetched when it nears the screen.
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const r = await api.get('/analytics', query('summary')); if (keyRef.current === paramsKey) setD(r.data); }
    catch (e) { setError(errMsg(e, 'Could not load analytics.')); }
    finally { setLoading(false); }
  }, [query, paramsKey]);
  useEffect(() => { load(); }, [load]);
  const loadSection = useCallback(async (name) => {
    const r = await api.get('/analytics', query(name));
    if (keyRef.current === paramsKey) setD((prev) => (prev ? { ...prev, ...r.data } : prev));
  }, [query, paramsKey]);
  useEffect(() => { if (isAdmin) api.get('/users/assignable').then((r) => setStaffList(r.data.data)).catch(() => {}); }, [isAdmin]);

  if (!d && loading) return <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress aria-label="Loading" /></Box>;
  if (!d) return <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>;

  const k = d.kpi;
  const hasMonthly = d.monthly.some((m) => m.enquiries || m.prospects || m.customers || m.visits || m.revenue);
  const hasPerf = !!d.performance?.some((p) => p.value > 0);
  const hasMix = !!d.categoryMix && d.categoryMix.categories.length > 0 && d.categoryMix.data.some((r) => d.categoryMix.categories.some((c) => r[c] > 0));
  const funnelTop = d.funnel?.[0]?.value || 0;

  return (
    <Box sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1">Dashboard</Typography>
          <Typography color="text.secondary">Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}. Here is how the business is doing.</Typography>
        </Box>
        <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
        {isAdmin && (
          <TextField select size="small" label="Viewing" value={staffId} onChange={(e) => setStaffId(e.target.value)} sx={{ minWidth: 190 }}>
            <MenuItem value="">Everyone</MenuItem>
            {staffList.map((u) => <MenuItem key={u.id} value={String(u.id)}>{u.name}</MenuItem>)}
          </TextField>
        )}
        <ToggleButtonGroup size="small" exclusive value={months} onChange={(_, v) => v && setMonths(v)} aria-label="Time range">
          <ToggleButton value={3}>3 months</ToggleButton><ToggleButton value={6}>6 months</ToggleButton><ToggleButton value={12}>12 months</ToggleButton>
        </ToggleButtonGroup>
        </Stack>
      </Stack>
      {d.scope.own && <Alert severity="info" sx={{ mb: 2 }}>These numbers cover only the prospects, customers and deals you handle.</Alert>}
      {d.scope.staffName && <Alert severity="info" sx={{ mb: 2 }}>Showing the work of <b>{d.scope.staffName}</b> only.</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { icon: <PersonSearchOutlined fontSize="small" />, label: 'New enquiries', value: k.enquiries_period, hint: `${k.open_prospects} open prospects now` },
          { icon: <GroupsOutlined fontSize="small" />, label: 'Customers', value: k.customers, hint: `${k.customers_period} converted this period` },
          { icon: <TrendingUpRounded fontSize="small" />, label: 'Conversion rate', value: `${k.conversion_rate}%`, hint: `${k.converted_period} of ${k.prospects_period} prospects` },
          { icon: <EventOutlined fontSize="small" />, label: 'Upcoming visits', value: k.upcoming_visits, hint: 'Scheduled from today' },
          { icon: <PaymentsOutlined fontSize="small" />, label: 'Open pipeline', value: inrShort(k.pipeline_value), hint: 'Pending + negotiating quotes' },
          { icon: <EmojiEventsOutlined fontSize="small" />, label: 'Deals won', value: inrShort(k.won_value), hint: `${k.deals_won} accepted this period`, accent: 'secondary.main' },
          { icon: <NotificationsActiveOutlined fontSize="small" />, label: 'Overdue follow-ups', value: k.overdue_followups, hint: k.overdue_followups ? 'Customers needing a call' : 'All caught up', accent: k.overdue_followups ? '#a65d57' : undefined },
          { icon: <HomeWorkOutlined fontSize="small" />, label: 'Listings', value: k.properties, hint: `${k.featured} featured` },
        ].map((x) => <Grid key={x.label} item xs={6} md={3}><Kpi {...x} /></Grid>)}
      </Grid>

      <Grid container spacing={2}>
        {/* Bar + line: activity over time */}
        <Grid item xs={12}>
          <Card title="Activity over time" action={<Typography variant="caption" color="text.secondary">Bars: counts · Line: deal value won</Typography>}>
            {!hasMonthly ? <Empty /> : (
              <Box sx={{ height: 320 }} role="img" aria-label="Monthly enquiries, customers and site visits with deal value won">
                <ResponsiveContainer>
                  <ComposedChart data={d.monthly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ece8" />
                    <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="l" allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="r" orientation="right" tick={tick} tickLine={false} axisLine={false} tickFormatter={inrShort} width={64} />
                    <Tooltip {...tip} formatter={(v, n) => (n === 'Deal value won' ? inrShort(v) : v)} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="l" dataKey="enquiries" name="Enquiries" fill={COLORS[0]} radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="l" dataKey="customers" name="Customers" fill={COLORS[2]} radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="l" dataKey="visits" name="Site visits" fill={COLORS[3]} radius={[4, 4, 0, 0]} />
                    <Line yAxisId="r" type="monotone" dataKey="revenue" name="Deal value won" stroke={COLORS[5]} strokeWidth={2.5} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Card>
        </Grid>


        <LazyGroup name="performance" ready={!!d.performance} load={loadSection} height={360}>{() => (<>
        {/* Radar: CRM health */}
        <Grid item xs={12} md={6}>
          <Card title="CRM performance" action={<Typography variant="caption" color="text.secondary">% score, higher is better</Typography>}>
            {!hasPerf ? <Empty /> : (
              <Box sx={{ height: 320 }} role="img" aria-label={`CRM performance: ${d.performance.map((p) => `${p.metric} ${p.value}%`).join(', ')}`}>
                <ResponsiveContainer>
                  <RadarChart data={d.performance} outerRadius="72%">
                    <PolarGrid stroke="#dfe5e0" />
                    <PolarAngleAxis dataKey="metric" tick={tick} />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} tickCount={5} tick={{ fontSize: 10, fill: '#8a968f' }} axisLine={false} />
                    <Radar name="Score" dataKey="value" stroke={COLORS[0]} fill={COLORS[0]} fillOpacity={0.3} strokeWidth={2} dot={{ r: 3, fill: COLORS[0] }} />
                    <Tooltip {...tip} formatter={(v) => `${v}%`} />
                  </RadarChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Card>
        </Grid>

        {/* Radar: category mix */}
        <Grid item xs={12} md={6}>
          <Card title="Demand by category" action={<Typography variant="caption" color="text.secondary">Share of each activity, %</Typography>}>
            {!hasMix ? <Empty>Link enquiries and customers to properties to see demand by category.</Empty> : (
              <Box sx={{ height: 320 }} role="img" aria-label="Share of enquiries, customers, visits, quotations and deals by property category">
                <ResponsiveContainer>
                  <RadarChart data={d.categoryMix.data} outerRadius="72%">
                    <PolarGrid stroke="#dfe5e0" />
                    <PolarAngleAxis dataKey="metric" tick={tick} />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} tickCount={5} tick={{ fontSize: 10, fill: '#8a968f' }} axisLine={false} />
                    {d.categoryMix.categories.map((c, i) => <Radar key={c} name={c} dataKey={c} stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.18} strokeWidth={2} />)}
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Tooltip {...tip} formatter={(v) => `${v}%`} />
                  </RadarChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Card>
        </Grid>

        </>)}</LazyGroup>

        <LazyGroup name="breakdown" ready={!!d.funnel} load={loadSection} height={420}>{() => (<>
        {/* Pie: property mix */}
        <Grid item xs={12} sm={6} lg={4}><PieCard title="Listings by category" data={d.propertyTypes} /></Grid>

        {/* Bar: funnel */}
        <Grid item xs={12} md={6}>
          <Card title="Sales funnel" action={<Typography variant="caption" color="text.secondary">Prospect → deal won</Typography>}>
            {!funnelTop ? <Empty /> : (
              <Box sx={{ height: 280 }} role="img" aria-label={`Funnel: ${d.funnel.map((f) => `${f.name} ${f.value}`).join(', ')}`}>
                <ResponsiveContainer>
                  <BarChart data={d.funnel} layout="vertical" margin={{ top: 4, right: 36, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8ece8" />
                    <XAxis type="number" allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="name" tick={tick} tickLine={false} axisLine={false} width={78} />
                    <Tooltip {...tip} formatter={(v) => [`${v} (${Math.round((v / funnelTop) * 100)}% of prospects)`, 'Count']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} label={{ position: 'right', fontSize: 12, fill: '#17251f' }}>
                      {d.funnel.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Card>
        </Grid>

        {/* Bar: top properties */}
        <Grid item xs={12} md={6}>
          <Card title="Most enquired properties">
            {!d.topProperties.length ? <Empty /> : (
              <Box sx={{ height: 280 }} role="img" aria-label="Top properties by enquiries and customers">
                <ResponsiveContainer>
                  <BarChart data={d.topProperties.map((p) => ({ ...p, short: p.name.length > 22 ? `${p.name.slice(0, 21)}…` : p.name }))} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8ece8" />
                    <XAxis type="number" allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="short" tick={tick} tickLine={false} axisLine={false} width={130} />
                    <Tooltip {...tip} labelFormatter={(_, p) => p?.[0]?.payload?.name} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="enquiries" name="Enquiries" fill={COLORS[0]} radius={[0, 4, 4, 0]} />
                    <Bar dataKey="customers" name="Customers" fill={COLORS[3]} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Card>
        </Grid>

        {/* Pies */}
        <Grid item xs={12} sm={6} lg={3}><PieCard title="Customers by stage" data={d.stages} /></Grid>
        <Grid item xs={12} sm={6} lg={3}><PieCard title="Negotiation status" data={d.negotiation} /></Grid>
        <Grid item xs={12} sm={6} lg={3}><PieCard title="Customer interest" data={d.interest} /></Grid>
        <Grid item xs={12} sm={6} lg={3}><PieCard title="Lead sources" data={d.sources.map((s) => ({ ...s, name: s.name === 'contact' ? 'Contact form' : 'Property enquiry' }))} /></Grid>

        </>)}</LazyGroup>

        <LazyGroup name="activity" ready={!!d.recent} load={loadSection} height={240}>{() => (<>
        {/* Team performance (administrators, whole-team view) */}
        {d.team?.length > 0 && (
          <Grid item xs={12}>
            <Card title="Team performance" action={<Typography variant="caption" color="text.secondary">Last {months} months</Typography>}>
              <TableContainer>
                <Table size="small" aria-label="Team performance">
                  <TableHead><TableRow><TableCell>Staff</TableCell><TableCell align="right">Customers</TableCell><TableCell align="right">Converted</TableCell><TableCell align="right">Visits done</TableCell><TableCell align="right">Deals won</TableCell><TableCell align="right">Value won</TableCell><TableCell>Last active</TableCell></TableRow></TableHead>
                  <TableBody>
                    {d.team.map((t) => (
                      <TableRow key={t.id} hover sx={{ cursor: 'pointer', opacity: t.active ? 1 : 0.55 }} onClick={() => setStaffId(String(t.id))}>
                        <TableCell sx={{ fontWeight: 600 }}>{t.name}</TableCell>
                        <TableCell align="right">{t.customers}</TableCell><TableCell align="right">{t.converted}</TableCell><TableCell align="right">{t.visits_done}</TableCell>
                        <TableCell align="right">{t.deals_won}</TableCell><TableCell align="right">{inrShort(t.won_value)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{t.last_active ? fmtDateTime(t.last_active) : 'Never'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Select a row to see that person’s own dashboard.</Typography>
            </Card>
          </Grid>
        )}

        {/* Recent activity */}
        <Grid item xs={12}>
          <Card title={d.scope.own ? 'My recent activity' : 'Recent CRM activity'} action={can('customers') && <Button component={Link} to="/admin/crm/customers" size="small">Open CRM</Button>}>
            {!d.recent.length ? <Empty>No activity yet.</Empty> : (
              <Stack divider={<Box sx={{ borderTop: '1px solid', borderColor: 'divider' }} />}>
                {d.recent.map((r, i) => (
                  <Stack key={i} direction="row" justifyContent="space-between" gap={2} sx={{ py: 1 }}>
                    <Typography variant="body2"><b>{ACTIVITY[r.action] || r.action}</b> <Box component="span" color="text.secondary">by {r.actor_name || 'System'}</Box></Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.created_at)}</Typography>
                  </Stack>
                ))}
              </Stack>
            )}
          </Card>
        </Grid>
        </>)}</LazyGroup>
      </Grid>
      
    </Box>
  );
}
