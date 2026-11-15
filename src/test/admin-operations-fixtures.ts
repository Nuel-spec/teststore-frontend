import { makeOrder } from './checkout-fixtures';
import { mockProduct } from './catalogue-fixtures';
import {
  orderSchema,
  progressSchema,
  orderChange,
  portionChange,
  createRequest,
  reviewRequest,
  inspectRequest,
  nextStatuses,
} from '../features/admin-operations/contracts';
import type {
  Order,
  Progress,
  ReturnRequest,
} from '../features/admin-operations/contracts';
export const operationalOrderId = '33333333-3333-4333-8333-333333333333';
export const operationalPortionId = '77777777-7777-4777-8777-777777777777';
export const operationalRequestId = '88888888-8888-4888-8888-000000000001';
export class AdminOperationsFixture {
  order: Order = orderSchema.parse({
    ...makeOrder(),
    status: 'paid',
    version: 2,
    suborders: [
      {
        id: operationalPortionId,
        sellerId: null,
        itemsSubtotalMinor: mockProduct.priceMinor * 2,
        deliveryFeeMinor: 500000,
        commissionMinor: 0,
        items: [
          {
            productId: mockProduct.id,
            name: 'Synthetic Operational Item',
            quantity: 2,
            unitPriceMinor: mockProduct.priceMinor,
            lineTotalMinor: mockProduct.priceMinor * 2,
          },
        ],
      },
    ],
    itemsSubtotalMinor: mockProduct.priceMinor * 2,
    totalMinor: mockProduct.priceMinor * 2 + 500000,
  });
  progress: Progress = progressSchema.parse({
    orderId: operationalOrderId,
    paymentStatus: 'paid',
    status: 'paid',
    portions: [
      {
        suborderId: operationalPortionId,
        status: 'paid',
        version: 1,
        estimate: 'Company estimate',
        completedAt: null,
      },
    ],
    requests: [],
    events: [],
    policy: {
      version: '2026-10-28-approved',
      windowDays: 7,
      codEnabled: false,
      inspectionRequired: true,
    },
  });
  listOverride: ReturnRequest[] | undefined;
  allowed = true;
  readError: string | null = null;
  readTarget: 'order' | 'progress' | 'list' = 'order';
  actionError: string | null = null;
  loseNext = false;
  badReceipt = false;
  wrongOrder = false;
  expireOnChange = false;
  wireStrings = true;
  stockRestorations = 0;
  releases = 0;
  requestCounter = 0;
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  private keys = new Map<string, { body: string; id: string }>();
  private lines = new Map<string, { productId: string; quantity: number }[]>();
  setStatus(status: Progress['portions'][number]['status']) {
    const p = this.progress.portions[0]!;
    p.status = status;
    p.version++;
    p.completedAt = ['delivered', 'collected'].includes(status)
      ? '2026-11-15T12:00:00.000000Z'
      : null;
    this.sync();
  }
  addRequest(
    kind: 'return' | 'cancellation' = 'return',
    status: ReturnRequest['status'] = 'requested',
  ) {
    this.requestCounter++;
    const r: ReturnRequest = {
      id: `88888888-8888-4888-8888-${this.requestCounter.toString().padStart(12, '0')}`,
      orderId: this.order.id,
      suborderId: operationalPortionId,
      kind,
      reason: kind === 'return' ? 'defective' : 'customer_request',
      status,
      version: status === 'requested' ? 1 : 2,
      amountMinor: status === 'requested' ? 0 : mockProduct.priceMinor,
      deliveryMinor: 0,
      commissionMinor: 0,
      sellerNetMinor: 0,
    };
    this.progress.requests.push(r);
    this.lines.set(r.id, [{ productId: mockProduct.id, quantity: 1 }]);
    return r;
  }
  private sync() {
    this.progress.paymentStatus = this.order.status;
    const states = this.progress.portions.map((p) => p.status);
    this.progress.status =
      this.order.status !== 'paid'
        ? this.order.status
        : states.every((s) => s === 'cancelled')
          ? 'cancelled'
          : states.every((s) =>
                ['delivered', 'collected', 'cancelled'].includes(s),
              )
            ? 'completed'
            : states.every((s) => s === 'paid')
              ? 'paid'
              : 'in_progress';
  }
  private event(
    event: string,
    suborderId: string | null = null,
    requestId: string | null = null,
  ) {
    this.progress.events.push({
      event,
      suborderId,
      requestId,
      createdAt: '2026-11-15T12:00:00.000000Z',
      details: {},
    });
  }
  handle(method: string, url: string, headers: Headers, body: unknown) {
    this.requests.push({ method, url, headers, body });
    const u = new URL(url),
      path = u.pathname;
    const fail = (
      code: string,
      status = code === 'FORBIDDEN'
        ? 403
        : code === 'NOT_FOUND'
          ? 404
          : code === 'INVALID_INPUT'
            ? 400
            : code === 'RATE_LIMITED'
              ? 429
              : 409,
    ) => ({ status, json: { error: { code } } });
    const ok = (data: unknown, status = 200) => ({
      status,
      json: { data: structuredClone(data) },
    });
    if (!this.allowed) return fail('FORBIDDEN');
    if (method === 'GET') {
      const target =
        path === '/api/v1/admin/returns'
          ? 'list'
          : path.startsWith('/api/v1/admin/fulfilment/')
            ? 'progress'
            : 'order';
      if (this.readError && this.readTarget === target)
        return fail(this.readError, 503);
      if (target === 'list') {
        if ([...u.searchParams.keys()].some((k) => k !== 'after'))
          return fail('INVALID_INPUT');
        const after = u.searchParams.get('after') ?? '';
        const items = (this.listOverride ?? this.progress.requests)
          .filter((r) => r.id > after)
          .sort((a, b) => a.id.localeCompare(b.id));
        return ok({
          items: items.slice(0, 50),
          nextCursor: items.length > 50 ? items[49]!.id : null,
        });
      }
      if (path.split('/')[5] !== this.order.id) return fail('NOT_FOUND');
      this.sync();
      if (target === 'order')
        return ok({
          ...this.order,
          ...(this.wrongOrder ? { id: operationalPortionId } : {}),
        });
      return ok({
        ...this.progress,
        portions: this.progress.portions.map((p) => ({
          ...p,
          version: this.wireStrings ? String(p.version) : p.version,
        })),
      });
    }
    if (this.actionError) return fail(this.actionError);
    const commit = (data: unknown) => {
      this.sync();
      if (this.loseNext) {
        this.loseNext = false;
        return fail('INTERNAL_ERROR', 503);
      }
      if (this.badReceipt && typeof data === 'object' && data !== null)
        return ok({
          ...data,
          id: operationalPortionId,
          orderId: operationalPortionId,
        });
      return ok(data);
    };
    if (
      path === `/api/v1/admin/orders/${this.order.id}/status` &&
      method === 'PATCH'
    ) {
      const b = orderChange.safeParse(body);
      if (!b.success) return fail('INVALID_INPUT');
      if (this.expireOnChange && this.order.status === 'pending_payment') {
        this.order.status = 'expired';
        this.order.version++;
        this.releases++;
        this.progress.portions = [];
        return commit(this.order);
      }
      if (b.data.expectedVersion !== this.order.version)
        return fail('STALE_ORDER_VERSION');
      if (this.order.status !== 'pending_payment')
        return fail('INVALID_ORDER_TRANSITION');
      this.order.status = b.data.status;
      this.order.version++;
      this.releases++;
      this.progress.portions = [];
      return commit(this.order);
    }
    if (
      path === `/api/v1/admin/fulfilment/${operationalPortionId}/status` &&
      method === 'PATCH'
    ) {
      const b = portionChange.safeParse(body);
      if (!b.success) return fail('INVALID_INPUT');
      const p = this.progress.portions[0]!;
      if (this.order.status !== 'paid') return fail('ORDER_NOT_FULFILLABLE');
      if (b.data.expectedVersion !== p.version)
        return fail('STALE_FULFILMENT_VERSION');
      if (
        !nextStatuses(this.order.fulfilment.kind, p.status).includes(
          b.data.status,
        )
      )
        return fail('INVALID_FULFILMENT_TRANSITION');
      if (
        this.progress.requests.some(
          (r) =>
            r.suborderId === p.suborderId &&
            ((r.kind === 'cancellation' && r.status === 'requested') ||
              (r.reason === 'failed_delivery' && r.status !== 'rejected')),
        )
      )
        return fail('CANCELLATION_PENDING');
      p.status = b.data.status;
      p.version++;
      if (b.data.estimate) p.estimate = b.data.estimate;
      if (['delivered', 'collected'].includes(p.status))
        p.completedAt = '2026-11-15T12:00:00.000000Z';
      this.event(`fulfilment_${p.status}`, p.suborderId);
      return commit({
        suborderId: p.suborderId,
        status: p.status,
        version: p.version,
      });
    }
    if (
      path === `/api/v1/admin/returns/orders/${this.order.id}` &&
      method === 'POST'
    ) {
      const b = createRequest.safeParse(body),
        key = headers.get('Idempotency-Key');
      if (!b.success || !key) return fail('INVALID_INPUT');
      const prior = this.keys.get(key);
      if (prior) {
        if (prior.body !== JSON.stringify(b.data))
          return fail('IDEMPOTENCY_CONFLICT');
        return ok(this.progress.requests.find((r) => r.id === prior.id));
      }
      if (this.order.status !== 'paid') return fail('ORDER_NOT_FULFILLABLE');
      const p = this.progress.portions.find(
        (p) => p.suborderId === b.data.suborderId,
      );
      if (!p) return fail('NOT_FOUND');
      if (
        b.data.kind === 'cancellation' &&
        ![
          'paid',
          'processing',
          'ready_for_handoff',
          'ready_for_pickup',
        ].includes(p.status)
      )
        return fail('CANCELLATION_CLOSED');
      if (
        b.data.kind === 'return' &&
        !['delivered', 'collected'].includes(p.status) &&
        !(
          b.data.reason === 'failed_delivery' &&
          ['shipped', 'ready_for_pickup'].includes(p.status)
        )
      )
        return fail('RETURN_NOT_DELIVERED');
      for (const line of b.data.lines) {
        const original = this.order.suborders
          .find((s) => s.id === p.suborderId)
          ?.items.find((i) => i.productId === line.productId);
        const claimed = this.progress.requests
          .filter((r) => r.status !== 'rejected')
          .reduce(
            (n, r) =>
              n +
              (this.lines.get(r.id)?.find((l) => l.productId === line.productId)
                ?.quantity ?? 0),
            0,
          );
        if (!original || line.quantity + claimed > original.quantity)
          return fail('RETURN_QUANTITY_EXCEEDED');
      }
      const r = this.addRequest(b.data.kind);
      r.reason = b.data.reason;
      this.lines.set(r.id, b.data.lines);
      this.keys.set(key, { body: JSON.stringify(b.data), id: r.id });
      this.event('return_requested', p.suborderId, r.id);
      const result = commit(r);
      return { ...result, status: result.status === 200 ? 201 : result.status };
    }
    const id = path.split('/')[5],
      r = this.progress.requests.find((r) => r.id === id);
    if (!r) return fail('NOT_FOUND');
    if (path.endsWith('/review') && method === 'PATCH') {
      const b = reviewRequest.safeParse(body);
      if (!b.success) return fail('INVALID_INPUT');
      if (b.data.expectedVersion !== r.version)
        return fail('STALE_RETURN_VERSION');
      if (r.status !== 'requested') return fail('INVALID_RETURN_TRANSITION');
      r.version++;
      if (b.data.decision === 'rejected') r.status = 'rejected';
      else {
        r.status = r.kind === 'cancellation' ? 'refund_pending' : 'approved';
        const lines = this.lines.get(r.id) ?? [];
        r.amountMinor = lines.reduce(
          (n, l) =>
            n +
            l.quantity *
              (this.order.suborders[0]!.items.find(
                (i) => i.productId === l.productId,
              )?.unitPriceMinor ?? 0),
          0,
        );
        if (r.kind === 'cancellation') {
          this.stockRestorations++;
          if (
            lines.reduce((n, l) => n + l.quantity, 0) ===
            this.order.suborders[0]!.items.reduce((n, l) => n + l.quantity, 0)
          ) {
            const p = this.progress.portions[0]!;
            p.status = 'cancelled';
            p.version++;
          }
        }
      }
      this.event(`return_${b.data.decision}`, r.suborderId, r.id);
      return commit(r);
    }
    if (path.endsWith('/inspection') && method === 'POST') {
      const b = inspectRequest.safeParse(body);
      if (!b.success) return fail('INVALID_INPUT');
      if (b.data.expectedVersion !== r.version)
        return fail('STALE_RETURN_VERSION');
      if (r.kind !== 'return' || r.status !== 'approved')
        return fail('INVALID_RETURN_TRANSITION');
      if (b.data.reasonCode === 'missing') return fail('RETURN_NOT_RECEIVED');
      r.status = 'refund_pending';
      r.version++;
      if (b.data.disposition === 'resellable') this.stockRestorations++;
      this.event('return_inspected', r.suborderId, r.id);
      return commit(r);
    }
    return fail('NOT_FOUND');
  }
}
