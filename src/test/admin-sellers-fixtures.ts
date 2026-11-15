import {
  decisionSchema,
  transitions,
} from '../features/admin-sellers/contracts';
import type {
  Audit,
  Decision,
  Seller,
} from '../features/admin-sellers/contracts';
export const adminActorId = '11111111-1111-4111-8111-111111111111';
export const adminSeller: Seller = {
  id: '77777777-7777-4777-8777-777777777777',
  userId: '55555555-5555-4555-8555-555555555555',
  sellerType: 'business',
  displayName: 'Synthetic Market Shop',
  businessName: 'Synthetic Market Shop Limited',
  phone: '+2348000000000',
  status: 'pending',
  identityStatus: 'not_started',
  version: 1,
};
export class AdminSellersFixture {
  sellers: Seller[] = [structuredClone(adminSeller)];
  histories = new Map<string, Audit>();
  allowed = true;
  readError: string | null = null;
  auditError: string | null = null;
  actionError: string | null = null;
  loseNext = false;
  invalidReceipt = false;
  wireVersionsAsStrings = true;
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  private auditCounter = 0;
  applyDecision(
    id: string,
    status: Decision['status'],
    reasonCode: Decision['reasonCode'] = 'manual_review',
    actorId = adminActorId,
  ) {
    const seller = this.sellers.find((item) => item.id === id);
    if (!seller || !transitions[seller.status].includes(status))
      throw new Error('Invalid synthetic decision.');
    const previous = seller.status;
    seller.status = status;
    seller.version++;
    const audit = this.histories.get(id) ?? [];
    this.auditCounter++;
    audit.push({
      id: `eeeeeeee-eeee-4eee-8eee-${this.auditCounter.toString().padStart(12, '0')}`,
      actorId,
      fromStatus: previous,
      toStatus: status,
      reasonCode,
      sellerVersion: seller.version,
      createdAt: new Date(
        Date.UTC(2026, 10, 15, 12, 0, this.auditCounter),
      ).toISOString(),
    });
    this.histories.set(id, audit);
    return seller;
  }
  handle(method: string, url: string, headers: Headers, body: unknown) {
    this.requests.push({ method, url, headers, body });
    const path = new URL(url).pathname,
      params = new URL(url).searchParams;
    const fail = (
      code: string,
      status = code === 'FORBIDDEN' || code === 'SELF_APPROVAL_FORBIDDEN'
        ? 403
        : code === 'RATE_LIMITED'
          ? 429
          : code === 'NOT_FOUND'
            ? 404
            : code === 'INVALID_INPUT'
              ? 400
              : 409,
    ) => ({ status, json: { error: { code } } });
    const ok = (data: unknown) => ({ status: 200, json: { data } });
    const projection = (seller: Seller) => ({
      ...seller,
      version: this.wireVersionsAsStrings
        ? String(seller.version)
        : seller.version,
    });
    if (!this.allowed) return fail('FORBIDDEN');
    if (method === 'GET') {
      if (this.readError) return fail(this.readError, 503);
      if (path === '/api/v1/admin/sellers') {
        if ([...params.keys()].some((key) => key !== 'after'))
          return fail('INVALID_INPUT');
        const after = params.get('after') ?? '';
        const items = this.sellers
          .filter((item) => item.id > after)
          .sort((a, b) => a.id.localeCompare(b.id));
        return ok({
          items: items.slice(0, 50).map(projection),
          nextCursor: items.length > 50 ? items[49]!.id : null,
        });
      }
      const id = path.split('/')[5],
        seller = this.sellers.find((item) => item.id === id);
      if (!seller) return fail('NOT_FOUND');
      if (path.endsWith('/decisions')) {
        if (this.auditError)
          return fail(
            this.auditError,
            this.auditError === 'FORBIDDEN' ? 403 : 503,
          );
        return ok(
          (this.histories.get(id!) ?? []).map((row) => ({
            ...row,
            sellerVersion: this.wireVersionsAsStrings
              ? String(row.sellerVersion)
              : row.sellerVersion,
          })),
        );
      }
      return ok(projection(seller));
    }
    const id = path.split('/')[5],
      seller = this.sellers.find((item) => item.id === id);
    if (method !== 'PATCH' || !path.endsWith('/status') || !seller)
      return fail('NOT_FOUND');
    if (seller.userId === adminActorId) return fail('SELF_APPROVAL_FORBIDDEN');
    if (this.actionError) return fail(this.actionError);
    const input = decisionSchema.safeParse(body);
    if (!input.success) return fail('INVALID_INPUT');
    if (input.data.expectedVersion !== seller.version)
      return fail('STALE_SELLER_VERSION');
    if (!transitions[seller.status].includes(input.data.status))
      return fail('INVALID_SELLER_TRANSITION');
    const updated = this.applyDecision(
      seller.id,
      input.data.status,
      input.data.reasonCode,
    );
    if (this.loseNext) {
      this.loseNext = false;
      return fail('INTERNAL_ERROR', 503);
    }
    return ok({
      ...updated,
      ...(this.invalidReceipt ? { id: adminSeller.userId } : {}),
    });
  }
}
