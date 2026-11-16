import { readFile, writeFile } from 'node:fs/promises';
import { format } from 'prettier';
const source = await readFile(
  new URL('../docs/design-inventory.md', import.meta.url),
  'utf8',
);
const rows = [];
let area = '';
for (const line of source.split(/\r?\n/)) {
  if (line.startsWith('## ')) area = line.slice(3).trim();
  else if (line.startsWith('- ') && line.endsWith('.png'))
    rows.push({ area, name: line.slice(2) });
}
if (rows.length !== 89)
  throw new Error(
    `Expected the 89 supplied references (90 requested); found ${rows.length}.`,
  );
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function coverage({ area, name }) {
  const key = name
    .toLowerCase()
    .replace(/ \(\d+\)/g, '')
    .replace('.png', '');
  let route,
    evidence,
    contract,
    status = 'adapted',
    notes =
      'Contract-backed functional equivalent; screenshot styling/variants are not a pixel-diff acceptance claim.';
  if (area === 'storefront') {
    if (/checkout/.test(key)) {
      route = '/checkout';
      contract = 'B05/B06 quote/order/payment';
      evidence = 'e2e/checkout.spec.ts';
    } else if (/payment/.test(key)) {
      route = `/checkout/orders/${id}`;
      contract = 'B06 server payment/receipt';
      evidence = 'e2e/checkout.spec.ts';
    } else if (key === 'order status') {
      route = `/orders/${id}`;
      contract = 'B08 fulfilment';
      evidence = 'e2e/customer-service.spec.ts';
    } else if (key === 'chat interface') {
      route = `/support/${id}`;
      contract = 'B11 owner-only HTTP history/messages';
      evidence = 'e2e/customer-service.spec.ts';
    } else if (/product/.test(key)) {
      route = `/products/${id}`;
      contract = 'B04 product/media + B05 basket';
      evidence = 'e2e/basket.spec.ts';
    } else if (/signup|reset password|verification|log.?in/.test(key)) {
      route =
        key === 'signup'
          ? '/signup'
          : key === 'reset password'
            ? '/reset-password'
            : key === 'verification'
              ? '/verify-email'
              : '/login';
      contract = 'B02 auth';
      evidence = 'e2e/auth.spec.ts';
    } else {
      route = '/';
      contract = 'B04 catalogue + B10 public banners';
      evidence = 'e2e/shells.spec.ts';
      notes =
        'Shared storefront/home/responsive variant; prototype area switcher deliberately excluded.';
    }
  } else if (area === 'sellers') {
    if (/verify identity|verification/.test(key)) {
      route = '/seller/settings/verification';
      contract = 'B03 profile/status only';
      evidence = 'e2e/seller-profile.spec.ts';
      status = 'blocked';
      notes =
        'Identity collection/verification contract is deferred; actual status and availability explanation only.';
    } else if (/contact details|settings profile|security/.test(key)) {
      route =
        key === 'security'
          ? '/seller/settings/security'
          : '/seller/settings/profile';
      contract = 'B03 read-only profile + B02 reset';
      evidence = 'e2e/seller-profile.spec.ts';
      status = 'limited';
      notes =
        'Profile reads/password reset supported; profile editing and identity collection unavailable.';
    } else if (/inventory|add product/.test(key)) {
      route =
        key === 'inventory' ? '/seller/inventory' : '/seller/products/new';
      contract = 'B04 owned content/images/versioned stock';
      evidence = 'e2e/seller-catalogue.spec.ts';
    } else if (/earnings|payment/.test(key)) {
      route = key === 'earnings' ? '/seller/earnings' : '/seller/payouts';
      contract = 'B09 seller earnings/payout/bank projections';
      evidence = 'e2e/seller-finance.spec.ts';
    } else if (/order|cancelled|ready for pickup/.test(key)) {
      route = '/seller/orders';
      contract = 'B08 seller portion list/preparation';
      evidence = 'e2e/seller-orders.spec.ts';
      status = 'limited';
      notes =
        'Seller prepares own items; company fulfilment/pickup states read-only, page-local filters.';
    } else {
      route = '/seller';
      contract = 'B03 approval guard + B09 actual earnings';
      evidence = 'e2e/navigation.spec.ts';
      status = 'limited';
      notes =
        'Shared seller shell/overview; no invented aggregate metrics or sales chart.';
    }
  } else if (area === 'admin') {
    if (/audit log/.test(key)) {
      route = '/admin/audit-log';
      contract = 'Existing B03/B08/B09 resource histories only';
      evidence = 'e2e/m14.spec.ts';
      status = 'blocked';
      notes =
        'No general audit feed/search/export API. Links to bounded real resource histories; no fabricated events.';
    } else if (/verify identity/.test(key)) {
      route = '/admin/verification';
      contract = 'B03 manual application review only';
      evidence = 'e2e/admin-sellers.spec.ts';
      status = 'blocked';
      notes =
        'No identity documents, identity approval or provider integration is available.';
    } else if (/verification|seller.?s? details|sellers/.test(key)) {
      route = '/admin/sellers';
      contract = 'B03 bounded seller list/manual decision/audit';
      evidence = 'e2e/admin-sellers.spec.ts';
      status = 'limited';
      notes =
        'Manual application review and bounded audit supported; identity verification remains deferred.';
    } else if (key === 'contact details') {
      route = '/seller/settings/profile';
      contract = 'B03 seller profile';
      evidence = 'e2e/seller-profile.spec.ts';
      status = 'limited';
      notes =
        'Reference is seller-profile content despite admin directory; no staff contact editor API.';
    } else if (key === 'catalogue') {
      route = '/admin/catalogue';
      contract = 'B04 admin company/seller catalogue/publication/categories';
      evidence = 'e2e/staff-business.spec.ts';
    } else if (/finance|earnings|payment status/.test(key)) {
      route = '/admin/finance';
      contract = 'B09 maker/checker finance and exact earnings';
      evidence = 'e2e/staff-business.spec.ts';
    } else if (key === 'report') {
      route = '/admin/reports';
      contract = 'B10 bounded exact reports/CSV';
      evidence = 'e2e/staff-business.spec.ts';
    } else if (/marketing content/.test(key)) {
      route = '/admin/content';
      contract = 'B10 banners/review moderation + B11 campaign metadata';
      evidence = 'e2e/m14.spec.ts';
      status = 'limited';
      notes =
        'Confirmed content/campaign workflows; no recipient metrics/directory, campaign list/content read or related-product-rule editor.';
    } else if (key === 'support') {
      route = '/admin/support';
      contract = 'B11 shared queue/assignment/plain-text replies';
      evidence = 'e2e/m14.spec.ts';
      status = 'limited';
      notes =
        'HTTP refresh/history; no agent-presence, SLA, unread/read receipts or customer context directory.';
    } else if (/order|delivery|cancelled|ready for pickup|returns/.test(key)) {
      route = /returns/.test(key)
        ? '/admin/returns'
        : /delivery/.test(key)
          ? '/admin/delivery'
          : key === 'cancelled'
            ? '/admin/cancelled'
            : key === 'ready for pickup'
              ? '/admin/ready-for-pickup'
              : '/admin/orders';
      contract = 'B06/B08 known-order lifecycle and bounded returns';
      evidence = 'e2e/admin-operations.spec.ts';
      status = 'limited';
      notes =
        'Known-ID order/delivery lookup; actual returns queue. No global order/delivery discovery or return-line evidence API.';
    } else {
      route = '/admin';
      contract = 'B03 actual bounded application projection';
      evidence = 'e2e/navigation.spec.ts';
      status = 'limited';
      notes =
        'Shared admin shell/overview; no fabricated marketplace metrics or prototype area switcher.';
    }
  } else throw new Error('Unrecognized reference area.');
  return {
    reference: `${area}/${name}`,
    route,
    status,
    contract,
    evidence,
    notes,
  };
}
const matrix = rows
  .map(coverage)
  .sort((a, b) => a.reference.localeCompare(b.reference));
const path = new URL('../docs/release/screenshot-matrix.json', import.meta.url);
if (process.argv.includes('--write'))
  await writeFile(
    path,
    await format(JSON.stringify(matrix), { parser: 'json' }),
  );
const saved = JSON.parse(await readFile(path, 'utf8'));
if (
  saved.length !== rows.length ||
  new Set(saved.map((v) => v.reference)).size !== rows.length ||
  matrix.some((v) => !saved.some((s) => s.reference === v.reference))
)
  throw new Error('Missing/duplicated screenshot audit rows.');
for (const row of saved) {
  if (!row.route.startsWith('/') || !row.contract || !row.notes)
    throw new Error('Incomplete audit mapping.');
  await readFile(new URL('../' + row.evidence, import.meta.url));
}
console.log(
  JSON.stringify(
    {
      references: saved.length,
      requested: 90,
      missingRequestedReferences: 90 - saved.length,
      statuses: Object.fromEntries(
        ['adapted', 'limited', 'blocked'].map((s) => [
          s,
          saved.filter((r) => r.status === s).length,
        ]),
      ),
      note: 'Mapping/functional evidence, not pixel-perfect or production acceptance.',
    },
    null,
    2,
  ),
);
