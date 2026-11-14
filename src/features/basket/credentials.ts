import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import type { Identity } from './contracts';

export type IdentityResult =
  | { data: Pick<Identity, 'id' | 'ownerType'>; error?: never }
  | { error: FetchBaseQueryError; data?: never };

/** Credential routing only; basket contents and versions live in RTK Query. */
export class BasketCredentials {
  revision = 0;
  private guest: { id: string; token: string } | undefined;
  private customers = new Map<string, string>();
  private pending = new Map<string, Promise<IdentityResult>>();
  getId(scope: string) {
    return scope === 'guest' ? this.guest?.id : this.customers.get(scope);
  }
  guestIdentity() {
    return this.guest;
  }
  installGuest(id: string, token: string) {
    this.guest = { id, token };
  }
  installCustomer(scope: string, id: string) {
    this.customers.set(scope, id);
  }
  clearGuest() {
    this.guest = undefined;
  }
  clearCustomers() {
    this.customers.clear();
    this.revision++;
  }
  async createOnce(
    scope: string,
    create: () => Promise<IdentityResult>,
  ): Promise<IdentityResult> {
    const existing = this.getId(scope);
    if (existing)
      return {
        data: {
          id: existing,
          ownerType: scope === 'guest' ? 'guest' : 'customer',
        },
      };
    let pending = this.pending.get(scope);
    if (!pending) {
      pending = create().finally(() => this.pending.delete(scope));
      this.pending.set(scope, pending);
    }
    return pending;
  }
}

export function basketCredentials(extra: unknown) {
  return typeof extra === 'object' &&
    extra !== null &&
    'basket' in extra &&
    extra.basket instanceof BasketCredentials
    ? extra.basket
    : undefined;
}
