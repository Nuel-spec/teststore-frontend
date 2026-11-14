import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { env } from '../config/env';
import { BearerCredentials } from './bearer-credentials';
import type { FetchArgs } from '@reduxjs/toolkit/query';

function guestHeaders(headers: FetchArgs['headers']) {
  if (headers instanceof Headers)
    return headers.has('X-Guest-Token') || headers.has('X-Order-Token');
  if (Array.isArray(headers))
    return headers.some(
      ([key, value]) =>
        value !== undefined &&
        ['x-guest-token', 'x-order-token'].includes(key?.toLowerCase() ?? ''),
    );
  return headers
    ? Object.entries(headers).some(
        ([key, value]) =>
          value !== undefined &&
          ['x-guest-token', 'x-order-token'].includes(key.toLowerCase()),
      )
    : false;
}

export const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.VITE_API_BASE_URL,
  timeout: 15000,
  prepareHeaders(headers, { extra }) {
    if (
      !headers.has('X-Guest-Token') &&
      !headers.has('X-Order-Token') &&
      extra instanceof BearerCredentials &&
      extra.accessToken
    ) {
      headers.set('Authorization', `Bearer ${extra.accessToken}`);
    }
    return headers;
  },
});

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: async (args: string | FetchArgs, api, options) => {
    const guestRequest = typeof args !== 'string' && guestHeaders(args.headers);
    const credentials = api.extra;
    const revision =
      credentials instanceof BearerCredentials
        ? credentials.revision
        : undefined;
    const originalToken =
      credentials instanceof BearerCredentials
        ? credentials.accessToken
        : undefined;
    let result = await rawBaseQuery(args, api, options);
    if (
      result.error?.status === 401 &&
      !guestRequest &&
      credentials instanceof BearerCredentials &&
      credentials.revision === revision &&
      credentials.accessToken
    ) {
      const recovered =
        credentials.accessToken !== originalToken ||
        (await credentials.reauthenticate?.(api));
      if (recovered && credentials.revision === revision) {
        result = await rawBaseQuery(args, api, options);
      }
      if (result.error?.status === 401 && credentials.revision === revision)
        credentials.clear();
    }
    return result;
  },
  endpoints: () => ({}),
});
