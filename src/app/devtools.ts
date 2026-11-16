import type { Action } from '@reduxjs/toolkit';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// The extension's generic sanitizer signatures retain the input type. Return a
// separate monitor snapshot, clearing every field before adding safe metadata.
function emptySnapshot<T>(value: T) {
  const snapshot = Object.assign({}, value);
  for (const key of Reflect.ownKeys(snapshot))
    Reflect.deleteProperty(snapshot, key);
  return snapshot;
}

function endpoint(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9]{0,79}$/.test(value)
    ? value
    : undefined;
}

function operations(value: unknown) {
  if (!record(value)) return [];
  return Object.values(value).flatMap((entry) => {
    if (!record(entry)) return [];
    const status = entry.status;
    return [
      {
        endpointName: endpoint(entry.endpointName),
        status:
          typeof status === 'string' &&
          ['uninitialized', 'pending', 'fulfilled', 'rejected'].includes(status)
            ? status
            : undefined,
      },
    ];
  });
}

export function sanitizeDebugAction<A extends Action>(action: A): A {
  const snapshot = emptySnapshot(action);
  Reflect.set(snapshot, 'type', action.type);
  const meta: unknown = Reflect.get(action, 'meta');
  if (record(meta) && record(meta.arg)) {
    Reflect.set(snapshot, 'endpointName', endpoint(meta.arg.endpointName));
  }
  return snapshot;
}

export function sanitizeDebugState<S>(state: S): S {
  const snapshot = emptySnapshot(state);
  const api = record(state) && record(state.api) ? state.api : undefined;
  Reflect.set(snapshot, 'api', {
    queries: operations(api?.queries),
    mutations: operations(api?.mutations),
  });
  return snapshot;
}

export const developmentDevTools = {
  name: 'TestStore (local debug)',
  maxAge: 50,
  trace: false,
  // Observe lifecycle metadata; do not replay server operations or persist them.
  features: { pause: true },
  actionSanitizer: sanitizeDebugAction,
  stateSanitizer: sanitizeDebugState,
};
