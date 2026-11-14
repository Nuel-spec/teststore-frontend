import { applicationSchema } from '../features/seller-profile/contracts';
import type { SellerProfile } from '../features/seller-profile/contracts';
import { mockUser } from './auth-fixtures';
export const sellerProfile: SellerProfile = {
  id: '77777777-7777-4777-8777-777777777777',
  userId: mockUser().data.id,
  sellerType: 'individual',
  displayName: 'Synthetic Store',
  businessName: null,
  phone: '+2348000000000',
  status: 'approved',
  identityStatus: 'not_started',
  version: 1,
};
export class SellerProfileFixture {
  profile: SellerProfile | null = null;
  requests: {
    method: string;
    path: string;
    body: unknown;
    headers: Headers;
  }[] = [];
  handle(method: string, path: string, headers: Headers, body: unknown) {
    this.requests.push({ method, path, body, headers });
    const fail = (code: string, status: number) => ({
      status,
      json: { error: { code } },
    });
    const ok = (data: unknown, status = 200) => ({ status, json: { data } });
    if (!headers.has('authorization')) return fail('UNAUTHENTICATED', 401);
    if (path === '/api/v1/sellers/me/capabilities')
      return this.profile
        ? ok({
            sellerId: this.profile.id,
            status: this.profile.status,
            canSell: this.profile.status === 'approved',
            identityStatus: 'not_started',
            identityVerified: false,
            verificationEnabled: false,
          })
        : fail('NOT_FOUND', 404);
    if (path === '/api/v1/sellers/me' && method === 'GET')
      return this.profile ? ok({ ...this.profile }) : fail('NOT_FOUND', 404);
    if (path === '/api/v1/sellers' && method === 'POST') {
      if (this.profile) return fail('SELLER_EXISTS', 409);
      const parsed = applicationSchema.safeParse(body);
      if (!parsed.success) return fail('INVALID_INPUT', 400);
      this.profile = {
        ...sellerProfile,
        ...parsed.data,
        businessName:
          parsed.data.sellerType === 'business'
            ? parsed.data.businessName
            : null,
        status: 'pending',
      };
      return ok({ ...this.profile }, 201);
    }
    return fail('NOT_FOUND', 404);
  }
}
