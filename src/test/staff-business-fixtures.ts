import { z } from 'zod';
import {
  SellerCatalogueFixture,
  syntheticImage,
  imageBase64,
} from './seller-catalogue-fixtures';
import { sellerProduct } from './seller-catalogue-fixtures';
import {
  financeStatement,
  financeBank,
  financePayout,
  financeSellerId,
} from './seller-finance-fixtures';
import type { Payout, Bank } from '../features/seller-finance/data';
import {
  commissionInput,
  decision,
  payoutCreate,
  recoveryInput,
} from '../features/admin-finance/contracts';
import { columns, querySchema } from '../features/reports/contracts';
import type { Query, Report } from '../features/reports/contracts';
import { mockCategories } from './catalogue-fixtures';
export {
  financeSellerId,
  financeBank,
  financePayout,
  syntheticImage,
  imageBase64,
};
export const financeActorId = '22222222-2222-4222-8222-222222222222';
export class StaffBusinessFixture {
  catalogue = new SellerCatalogueFixture();
  categories = mockCategories.map((c) => ({ ...c, active: true }));
  statement = structuredClone(financeStatement);
  banks: Bank[] = [structuredClone(financeBank)];
  payouts: Payout[] = [
    {
      ...financePayout,
      status: 'requested',
      version: 1,
      submitted: false,
      settled: false,
      restored: false,
    },
  ];
  events = new Map<string, { event: string }[]>();
  commission = {
    version: 1,
    sellerBps: 1000,
    companyBps: 0,
    basis: 'items_excluding_delivery',
  };
  allowed = true;
  actionError: string | null = null;
  readError: string | null = null;
  loseNext = false;
  badReceipt = false;
  selfApproval = false;
  exportTooLarge = false;
  reportTooLarge = false;
  reportPages = false;
  reportMoney = '900719925474099312345';
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  creations = new Map<string, { body: string; id: string }>();
  constructor() {
    this.catalogue.products[0] = {
      ...structuredClone(sellerProduct),
      sellerId: null,
      ownerType: 'company',
      published: false,
      images: [syntheticImage],
    };
    this.statement.recoveries = [
      {
        id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        refundId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        targetMinor: 2250000,
        approvedMinor: 0,
        appliedMinor: 0,
        version: 1,
      },
    ];
  }
  report(q: Query, complete = false): Report {
    const count = this.reportPages ? 51 : 1;
    const indexes = Array.from({ length: count }, (_, i) => i + 1);
    const all = indexes.map((index) => {
      const row: Record<string, string | null> = {};
      for (const c of columns[q.kind])
        row[c] =
          c === 'id'
            ? `88888888-8888-4888-8888-${index.toString().padStart(12, '0')}`
            : c.endsWith('Id')
              ? financeSellerId
              : c === 'occurredAt'
                ? '2026-11-15T12:00:00.000000Z'
                : c.endsWith('Minor')
                  ? (
                      BigInt(this.reportMoney) / BigInt(count) +
                      (index === count
                        ? BigInt(this.reportMoney) % BigInt(count)
                        : 0n)
                    ).toString()
                  : c === 'paidUnits'
                    ? '2'
                    : c === 'source'
                      ? '=SYNTHETIC_FORMULA'
                      : c === 'reference'
                        ? financePayout.reference
                        : 'capture';
      return row;
    });
    const totals: Record<string, string> = { rowCount: String(count) };
    for (const c of columns[q.kind])
      if (c.endsWith('Minor') || c === 'paidUnits')
        totals[c] = all
          .reduce((sum, row) => sum + BigInt(row[c] ?? '0'), 0n)
          .toString();
    const remaining = all.filter((row) => !q.after || row.id! > q.after),
      items =
        complete || q.kind === 'balances' ? remaining : remaining.slice(0, 50);
    return {
      kind: q.kind,
      provider: q.provider,
      currency: 'NGN',
      from: q.from,
      to: q.to,
      timezone: 'UTC',
      basis:
        q.kind === 'balances'
          ? 'current_source_positions_not_period_flows'
          : 'persisted_source_events',
      ...(q.kind === 'balances'
        ? { observedAt: '2026-11-15T12:30:00.000Z' }
        : {}),
      totals,
      items,
      nextCursor:
        !complete && q.kind !== 'balances' && remaining.length > 50
          ? remaining[49]!.id!
          : null,
    };
  }

  handle(
    method: string,
    url: string,
    headers: Headers,
    body: unknown,
  ): { status: number; json: unknown; text?: string } {
    this.requests.push({ method, url, headers, body });
    const u = new URL(url),
      path = u.pathname;
    const finance =
        headers.get('authorization')?.startsWith('Bearer f') ?? false,
      admin = headers.get('authorization')?.startsWith('Bearer a') ?? false;
    const fail = (
      code: string,
      status = code === 'FORBIDDEN' || code === 'SELF_APPROVAL_FORBIDDEN'
        ? 403
        : code === 'INVALID_INPUT'
          ? 400
          : code === 'NOT_FOUND'
            ? 404
            : 409,
    ) => ({ status, json: { error: { code } } });
    const ok = (data: unknown, status = 200) => ({
      status,
      json: { data: structuredClone(data) },
    });
    if (!this.allowed || (!admin && !finance)) return fail('FORBIDDEN');
    if (method === 'GET' && this.readError) return fail(this.readError, 503);
    if (method !== 'GET' && this.actionError) return fail(this.actionError);
    const commit = (data: unknown, status = 200) => {
      if (this.loseNext) {
        this.loseNext = false;
        return fail('INTERNAL_ERROR', 503);
      }
      if (this.badReceipt && typeof data === 'object' && data !== null)
        return ok({ ...data, id: financeSellerId }, status);
      return ok(data, status);
    };
    if (path.startsWith('/api/v1/admin/products')) {
      if (!admin) return fail('FORBIDDEN');
      if (path.endsWith('/publication')) {
        const p = z
          .object({
            published: z.boolean(),
            expectedVersion: z.number().int().positive(),
          })
          .strict()
          .safeParse(body);
        const product = this.catalogue.products.find(
          (p) => p.id === path.split('/')[5],
        );
        if (!p.success) return fail('INVALID_INPUT');
        if (!product) return fail('NOT_FOUND');
        if (product.version !== p.data.expectedVersion)
          return fail('STALE_PRODUCT_VERSION');
        if (p.data.published && !product.images.length)
          return fail('PRODUCT_IMAGE_REQUIRED');
        product.version++;
        product.published = p.data.published;
        return commit({
          id: product.id,
          published: product.published,
          version: product.version,
        });
      }
      const r = this.catalogue.handle(
        method,
        url.replace('/admin/products', '/seller/products'),
        headers,
        body,
      );
      if (method === 'POST' && path === '/api/v1/admin/products') {
        const key = headers.get('Idempotency-Key');
        const prior = key ? this.catalogue.created.get(key) : undefined;
        const created = prior
          ? this.catalogue.products.find((p) => p.id === prior.product.id)
          : undefined;
        if (created) {
          created.sellerId = null;
          created.ownerType = 'company';
          for (const prior of this.catalogue.created.values()) {
            if (prior.product.id === created.id) {
              prior.product.sellerId = null;
              prior.product.ownerType = 'company';
            }
          }
          if (r.status === 201) return ok(created, r.status);
        }
      }
      return r;
    }
    if (path.startsWith('/api/v1/admin/categories')) {
      if (!admin) return fail('FORBIDDEN');
      const b = z
        .object({
          name: z.string().min(1),
          slug: z.string().min(1),
          active: z.boolean().optional(),
          expectedVersion: z.number().optional(),
        })
        .strict()
        .safeParse(body);
      if (!b.success) return fail('INVALID_INPUT');
      if (method === 'POST') {
        if (this.categories.some((c) => c.slug === b.data.slug))
          return fail('CATEGORY_EXISTS');
        const c = {
          id: '12121212-1212-4212-8212-121212121212',
          name: b.data.name,
          slug: b.data.slug,
          version: 1,
          active: true,
        };
        this.categories.push(c);
        return commit(c, 201);
      }
      const c = this.categories.find((c) => c.id === path.split('/')[5]);
      if (!c) return fail('NOT_FOUND');
      if (c.version !== b.data.expectedVersion)
        return fail('STALE_PRODUCT_VERSION');
      c.name = b.data.name;
      c.slug = b.data.slug;
      c.active = b.data.active ?? true;
      c.version++;
      return commit(c);
    }
    if (path.startsWith('/api/v1/admin/reports/')) {
      const kind = path.split('/')[5];
      const format = u.searchParams.get('format') ?? 'json';
      const p = querySchema.safeParse({
        kind,
        provider: u.searchParams.get('provider'),
        from: u.searchParams.get('from'),
        to: u.searchParams.get('to'),
        ...(u.searchParams.has('after')
          ? { after: u.searchParams.get('after') }
          : {}),
      });
      if (!p.success) return fail('INVALID_INPUT');
      if (this.reportTooLarge) return fail('REPORT_TOO_LARGE', 422);
      if (format === 'csv' && this.exportTooLarge)
        return fail('EXPORT_TOO_LARGE', 422);
      const d = this.report(p.data, format === 'csv');
      if (format === 'csv') {
        const cell = (v: unknown) => {
          const raw = String(v ?? '');
          return (
            '"' +
            (/^[=+\-@]/.test(raw) ? "'" : '') +
            raw.replaceAll('"', '""') +
            '"'
          );
        };
        return {
          status: 200,
          json: undefined,
          text:
            [
              columns[p.data.kind].map(cell).join(','),
              ...d.items.map((row) =>
                columns[p.data.kind].map((c) => cell(row[c])).join(','),
              ),
            ].join('\r\n') + '\r\n',
        };
      }
      return ok(d);
    }
    if (path.startsWith('/api/v1/admin/earnings/')) {
      if (path.split('/')[5] !== this.statement.sellerId)
        return fail('NOT_FOUND');
      const after = u.searchParams.get('after');
      return ok({
        ...this.statement,
        entries: this.statement.entries.filter((e) => !after || e.id > after),
      });
    }
    if (path === '/api/v1/finance/banks' && method === 'GET')
      return ok({ items: this.banks.filter((b) => b.current) });
    if (path.startsWith('/api/v1/finance/banks/')) {
      if (!finance) return fail('FORBIDDEN');
      const bank = this.banks.find((b) => b.id === path.split('/')[5]);
      if (!bank) return fail('NOT_FOUND');
      if (path.endsWith('/resolve')) {
        if (['pending', 'review'].includes(bank.status)) {
          bank.version++;
          bank.status = bank.nameMatches ? 'verified' : 'review';
        }
        return commit({ items: this.banks.filter((b) => b.current) });
      }
      const p = decision.safeParse(body);
      if (!p.success) return fail('INVALID_INPUT');
      if (bank.version !== p.data.expectedVersion || !bank.current)
        return fail('STALE_BANK_VERSION');
      if (
        p.data.decision === 'approved' &&
        (bank.status !== 'verified' || !bank.nameMatches)
      )
        return fail('BANK_NOT_VERIFIED');
      if (!['verified', 'review', 'pending'].includes(bank.status))
        return fail('INVALID_BANK_TRANSITION');
      bank.status = p.data.decision;
      bank.version++;
      return commit(bank);
    }
    if (path === '/api/v1/admin/commission') {
      if (method === 'GET') return ok(this.commission);
      if (!admin) return fail('FORBIDDEN');
      const p = commissionInput.safeParse(body);
      if (!p.success) return fail('INVALID_INPUT');
      if (this.commission.version !== p.data.expectedVersion)
        return fail('STALE_COMMISSION_VERSION');
      this.commission.version++;
      this.commission.sellerBps = p.data.sellerBps;
      return commit(this.commission);
    }
    if (path.startsWith('/api/v1/finance/recoveries/')) {
      if (!finance) return fail('FORBIDDEN');
      const p = recoveryInput.safeParse(body),
        r = this.statement.recoveries.find((r) => r.id === path.split('/')[5]);
      if (!p.success) return fail('INVALID_INPUT');
      if (!r) return fail('NOT_FOUND');
      if (r.version !== p.data.expectedVersion)
        return fail('STALE_RECOVERY_VERSION');
      const amount = p.data.decision === 'approved' ? p.data.amountMinor : 0;
      if (amount > r.targetMinor || amount < r.appliedMinor)
        return fail('RECOVERY_LIMIT_EXCEEDED');
      r.version++;
      r.approvedMinor = amount;
      r.appliedMinor = amount;
      return commit({ id: r.id, approvedMinor: amount });
    }
    if (path === '/api/v1/admin/payouts') {
      if (method === 'GET') {
        const after = u.searchParams.get('after') ?? '';
        const rows = this.payouts
          .filter((p) => p.id > after)
          .sort((a, b) => a.id.localeCompare(b.id));
        return ok({
          items: rows.slice(0, 50),
          nextCursor: rows.length > 50 ? rows[49]!.id : null,
        });
      }
      if (!admin) return fail('FORBIDDEN');
      const p = payoutCreate.safeParse(body),
        key = headers.get('Idempotency-Key');
      if (!p.success || !key) return fail('INVALID_INPUT');
      const old = this.creations.get(key);
      if (old) {
        if (old.body !== JSON.stringify(p.data))
          return fail('IDEMPOTENCY_CONFLICT');
        return ok(
          this.payouts.find((p) => p.id === old.id),
          201,
        );
      }
      if (
        !this.banks.some(
          (b) =>
            b.sellerId === p.data.sellerId &&
            b.current &&
            b.status === 'approved',
        )
      )
        return fail('BANK_NOT_APPROVED');
      if (p.data.sellerId !== financeSellerId) return fail('NOT_FOUND');
      if (BigInt(this.statement.availableMinor) < BigInt(p.data.amountMinor))
        return fail('INSUFFICIENT_AVAILABLE_EARNINGS');
      const payout: Payout = {
        ...financePayout,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        reference: 'lhp_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        sellerId: p.data.sellerId,
        amountMinor: p.data.amountMinor,
        status: 'requested',
        version: 1,
        submitted: false,
        settled: false,
        restored: false,
      };
      this.payouts.push(payout);
      this.statement.availableMinor = (
        BigInt(this.statement.availableMinor) - BigInt(payout.amountMinor)
      ).toString();
      this.statement.reservedMinor = (
        BigInt(this.statement.reservedMinor) + BigInt(payout.amountMinor)
      ).toString();
      this.creations.set(key, { body: JSON.stringify(p.data), id: payout.id });
      this.events.set(payout.id, [{ event: 'payout_requested' }]);
      return commit(payout, 201);
    }
    const payout = this.payouts.find((p) => p.id === path.split('/')[5]);
    if (!payout) return fail('NOT_FOUND');
    if (method === 'GET')
      return ok({
        ...payout,
        events: this.events.get(payout.id) ?? [{ event: 'payout_requested' }],
      });
    if (path.startsWith('/api/v1/finance/payouts/')) {
      if (!finance) return fail('FORBIDDEN');
      if (this.selfApproval) return fail('SELF_APPROVAL_FORBIDDEN');
      const p = decision.safeParse(body);
      if (!p.success) return fail('INVALID_INPUT');
      if (payout.version !== p.data.expectedVersion)
        return fail('STALE_PAYOUT_VERSION');
      if (
        payout.submitted ||
        !['requested', 'approved', 'review'].includes(payout.status)
      )
        return fail('INVALID_PAYOUT_TRANSITION');
      payout.status = p.data.decision;
      payout.version++;
      payout.restored = p.data.decision === 'rejected';
      const events = this.events.get(payout.id) ?? [];
      events.push({ event: `payout_${p.data.decision}` });
      this.events.set(payout.id, events);
      return commit(payout);
    }
    if (path.endsWith('/reconcile')) {
      if (payout.status === 'approved') {
        payout.status = 'pending';
        payout.submitted = true;
        payout.version++;
      } else if (payout.status === 'pending') {
        payout.status = 'succeeded';
        payout.settled = true;
        payout.version++;
      }
      return commit({ ...payout, events: this.events.get(payout.id) ?? [] });
    }
    return fail('NOT_FOUND');
  }
}
