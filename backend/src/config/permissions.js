/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
// Single source of truth for the modules an administrator can delegate to staff.
// `actions` lists the checkboxes that exist for a module (other cells stay blank in the permissions table).
const MODULES = [
  { key: 'dashboard', label: 'Dashboard', group: 'Overview', actions: ['view'] },
  { key: 'properties', label: 'Properties', group: 'Website', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'enquiries', label: 'Enquiries', group: 'Website', actions: ['view', 'edit', 'delete'] },
  { key: 'prospects', label: 'Prospects', group: 'CRM', actions: ['view', 'edit'], note: 'Edit = convert to customer' },
  { key: 'customers', label: 'Customers', group: 'CRM', actions: ['view', 'edit'] },
  { key: 'conversations', label: 'Conversations', group: 'CRM', actions: ['view', 'create'] },
  { key: 'visits', label: 'Site visits', group: 'CRM', actions: ['view', 'create', 'edit'] },
  { key: 'quotations', label: 'Quotations', group: 'CRM', actions: ['view', 'create', 'edit'] },
];
const ACTIONS = ['view', 'create', 'edit', 'delete'];

// Keeps only known modules/actions, and makes any change imply "view" (you cannot edit what you cannot open).
function sanitize(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const m of MODULES) {
    const given = Array.isArray(input[m.key]) ? input[m.key] : [];
    const acts = m.actions.filter((a) => given.includes(a));
    if (acts.length && !acts.includes('view')) acts.unshift('view');
    if (acts.length) out[m.key] = ACTIONS.filter((a) => acts.includes(a));
  }
  return out;
}

const can = (user, module, action = 'view') => !!user && (user.role === 'admin' || (user.role === 'staff' && !!user.permissions?.[module]?.includes(action)));

// What the browser is told about the signed-in person. The server decides this; the frontend only reads it to show or hide
// menus and buttons. It is never what protects anything: every API route checks the same rules again on each request.
const accessOf = (user) => {
  const admin = user.role === 'admin';
  const crm = admin || user.role === 'staff';
  const modules = {};
  for (const m of MODULES) { const acts = m.actions.filter((a) => can(user, m.key, a)); if (acts.length) modules[m.key] = acts; }
  return {
    admin, crm, modules,
    home: admin ? '/admin' : !crm ? '/' : modules.prospects ? '/admin/crm/prospects' : '/admin', // where to go after signing in
    label: admin ? 'Administrator' : crm ? 'CRM staff' : user.email,
  };
};

module.exports = { MODULES, sanitize, can, accessOf };
