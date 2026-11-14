import type { BaseQueryApi } from '@reduxjs/toolkit/query';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { rawBaseQuery } from '../../shared/api/base-api';
import { tokenResponseSchema } from './contracts';

export class AuthCredentials extends BearerCredentials {
  private refreshToken: string | undefined;
  private pending: Promise<boolean> | undefined;

  constructor() {
    super();
    this.reauthenticate = (api) => {
      if (!this.pending) {
        this.pending = this.rotate(api).finally(() => {
          this.pending = undefined;
        });
      }
      return this.pending;
    };
  }

  install(value: unknown) {
    const parsed = tokenResponseSchema.safeParse(value);
    if (!parsed.success) return false;
    this.accessToken = parsed.data.data.accessToken;
    this.refreshToken = parsed.data.data.refreshToken;
    return true;
  }

  override clear() {
    super.clear();
    this.refreshToken = undefined;
  }

  private async rotate(api: BaseQueryApi) {
    if (!this.refreshToken) return false;
    const generation = this.revision;
    const token = this.refreshToken;
    // Consume locally before sending: uncertain outcomes must never be retried.
    this.refreshToken = undefined;
    try {
      const result = await rawBaseQuery(
        {
          url: '/api/v1/auth/refresh',
          method: 'POST',
          body: { refreshToken: token },
        },
        api,
        {},
      );
      if (generation !== this.revision) return false;
      if (!result.error && this.install(result.data)) return true;
    } catch {
      /* Fail closed on an uncertain refresh outcome. */
    }
    if (generation === this.revision) this.clear();
    return false;
  }
}
