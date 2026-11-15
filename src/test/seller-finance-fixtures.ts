import { bankInputSchema } from '../features/seller-finance/contracts';
import type {
  Bank,
  Payout,
  Statement,
} from '../features/seller-finance/contracts';

export const financeSellerId = '77777777-7777-4777-8777-777777777777';
export const emptyStatement: Statement = {
  sellerId: financeSellerId,
  provider: 'fake',
  currency: 'NGN',
  grossMinor: '0',
  commissionMinor: '0',
  deliveryMinor: '0',
  refundedNetMinor: '0',
  heldMinor: '0',
  availableMinor: '0',
  reservedMinor: '0',
  paidMinor: '0',
  sellerFeesMinor: '0',
  outstandingRecoveryMinor: '0',
  ledgerBalanceMinor: '0',
  recoveries: [],
  portions: [],
  entries: [],
  nextCursor: null,
};
export const financeStatement: Statement = {
  ...emptyStatement,
  grossMinor: '7500000',
  commissionMinor: '750000',
  deliveryMinor: '1000000',
  heldMinor: '2250000',
  availableMinor: '4500000',
  ledgerBalanceMinor: '6750000',
  entries: [
    {
      id: '88888888-8888-4888-8888-888888888888',
      suborderId: '99999999-9999-4999-8999-999999999999',
      payoutId: null,
      source: 'capture:synthetic-portion',
      kind: 'capture',
      sellerDeltaMinor: '6750000',
      grossMinor: '7500000',
      commissionMinor: '750000',
      deliveryMinor: '1000000',
      recoveryDeltaMinor: '0',
    },
  ],
  portions: [
    {
      id: '99999999-9999-4999-8999-999999999999',
      orderId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      gross: 5000000,
      commission: 500000,
      delivery: 500000,
      net: 4500000,
      refunded: 0,
      paid: 0,
      reserved: 0,
      offset: 0,
      eligible: true,
      available: 4500000,
      held: 0,
    },
  ],
};
export const financePayout: Payout = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  sellerId: financeSellerId,
  bankId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  provider: 'fake',
  reference: 'lhp_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  amountMinor: 1000000,
  currency: 'NGN',
  status: 'pending',
  version: 3,
  submitted: true,
  settled: false,
  restored: false,
  reviewReason: null,
};
export const financeBank: Bank = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  sellerId: financeSellerId,
  provider: 'fake',
  status: 'verified',
  version: 2,
  lastFour: '4567',
  bankCode: '058',
  accountName: 'Synthetic Seller',
  resolvedName: 'Synthetic Seller',
  nameMatches: true,
  current: true,
};
export class SellerFinanceFixture {
  statement = structuredClone(financeStatement);
  payouts: Payout[] = [structuredClone(financePayout)];
  banks: Bank[] = [];
  approved = true;
  readError: string | null = null;
  submitError: string | null = null;
  loseNext = false;
  bankReview = false;
  bankWrites = 0;
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  private submissions = new Map<string, { fingerprint: string; bank: Bank }>();
  handle(method: string, url: string, headers: Headers, body: unknown) {
    this.requests.push({ method, url, headers, body });
    const path = new URL(url).pathname;
    const fail = (code: string, status = 409) => ({
      status,
      json: { error: { code } },
    });
    const ok = (data: unknown, status = 200) => ({ status, json: { data } });
    if (!this.approved) return fail('SELLER_NOT_APPROVED', 403);
    if (method === 'GET') {
      if (this.readError)
        return fail(
          this.readError,
          this.readError === 'RATE_LIMITED' ? 429 : 503,
        );
      const after = new URL(url).searchParams.get('after') ?? '';
      if (path === '/api/v1/seller/earnings') {
        const entries = this.statement.entries
          .filter((item) => item.id > after)
          .sort((a, b) => a.id.localeCompare(b.id));
        return ok({
          ...this.statement,
          entries: entries.slice(0, 50),
          nextCursor: entries.length > 50 ? entries[49]!.id : null,
        });
      }
      if (path === '/api/v1/seller/payouts') {
        const items = this.payouts
          .filter((item) => item.id > after)
          .sort((a, b) => a.id.localeCompare(b.id));
        return ok({
          items: items.slice(0, 50),
          nextCursor: items.length > 50 ? items[49]!.id : null,
        });
      }
      if (path.startsWith('/api/v1/seller/payouts/')) {
        const payout = this.payouts.find(
          (item) => item.id === path.split('/')[5],
        );
        return payout
          ? ok({
              ...payout,
              events: [
                {
                  event: 'payout_requested',
                  details: { privateField: 'not displayed' },
                },
                { event: `payout_${payout.status}`, details: {} },
              ],
            })
          : fail('NOT_FOUND', 404);
      }
      if (path === '/api/v1/seller/bank')
        return ok({ items: this.banks.filter((item) => item.current) });
    }
    if (method !== 'POST' || path !== '/api/v1/seller/bank')
      return fail('NOT_FOUND', 404);
    if (this.submitError)
      return fail(
        this.submitError,
        this.submitError === 'RATE_LIMITED'
          ? 429
          : this.submitError === 'INVALID_INPUT'
            ? 400
            : 503,
      );
    const input = bankInputSchema.safeParse(body),
      key = headers.get('Idempotency-Key');
    if (!input.success || !key) return fail('INVALID_INPUT', 400);
    const fingerprint = JSON.stringify(input.data),
      previous = this.submissions.get(key);
    if (previous)
      return previous.fingerprint === fingerprint
        ? ok(previous.bank, 201)
        : fail('IDEMPOTENCY_CONFLICT');
    this.bankWrites++;
    for (const bank of this.banks) bank.current = false;
    const bank: Bank = {
      ...financeBank,
      id: `cccccccc-cccc-4ccc-8ccc-${this.bankWrites.toString().padStart(12, '0')}`,
      bankCode: input.data.bankCode,
      accountName: input.data.accountName,
      lastFour: input.data.accountNumber.slice(-4),
      status: this.bankReview ? 'review' : 'verified',
      nameMatches: !this.bankReview,
      resolvedName: this.bankReview
        ? 'Different Synthetic Beneficiary'
        : input.data.accountName,
    };
    this.banks.push(bank);
    this.submissions.set(key, { fingerprint, bank });
    if (this.loseNext) {
      this.loseNext = false;
      return fail('INTERNAL_ERROR', 503);
    }
    return ok(bank, 201);
  }
}
