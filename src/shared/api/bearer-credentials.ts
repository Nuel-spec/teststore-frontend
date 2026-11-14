import type { BaseQueryApi } from '@reduxjs/toolkit/query';

/** Per-store, memory-only transport credentials. Never part of Redux state. */
export class BearerCredentials {
  revision = 0;
  accessToken: string | undefined;
  reauthenticate: ((api: BaseQueryApi) => Promise<boolean>) | undefined;
  clear() {
    this.accessToken = undefined;
    this.revision++;
  }
}
