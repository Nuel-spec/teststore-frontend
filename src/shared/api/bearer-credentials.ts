import type { BaseQueryApi } from '@reduxjs/toolkit/query';

/** Per-store, memory-only transport credentials. Never part of Redux state. */
export class BearerCredentials {
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.revision;
  revision = 0;
  accessToken: string | undefined;
  reauthenticate: ((api: BaseQueryApi) => Promise<boolean>) | undefined;
  clear() {
    this.accessToken = undefined;
    this.revision++;
    for (const listener of this.listeners) listener();
  }
}
