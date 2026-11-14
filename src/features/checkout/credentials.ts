/** Only private credentials and operation keys; remote checkout data stays in RTK Query. */
export class CheckoutCredentials {
  revision = 0;
  private guests = new Map<string, string>();
  private paymentKeys = new Map<string, string>();
  installGuest(id: string, token: string) {
    this.guests.set(id, token);
  }
  guestToken(id: string) {
    return this.guests.get(id);
  }
  paymentKey(scope: string, id: string) {
    const owner = `${scope}:${id}`;
    let key = this.paymentKeys.get(owner);
    if (!key) {
      key = crypto.randomUUID();
      this.paymentKeys.set(owner, key);
    }
    return key;
  }
  clearCustomers() {
    this.revision++;
    for (const key of this.paymentKeys.keys())
      if (!key.startsWith('guest:')) this.paymentKeys.delete(key);
  }
}
export function checkoutCredentials(extra: unknown) {
  return typeof extra === 'object' &&
    extra !== null &&
    'checkout' in extra &&
    extra.checkout instanceof CheckoutCredentials
    ? extra.checkout
    : undefined;
}
