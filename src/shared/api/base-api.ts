import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { env } from '../config/env';
import { BearerCredentials } from './bearer-credentials';

export const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.VITE_API_BASE_URL,
  timeout: 15000,
  prepareHeaders(headers, { extra }) {
    if (extra instanceof BearerCredentials && extra.accessToken) {
      headers.set('Authorization', `Bearer ${extra.accessToken}`);
    }
    return headers;
  },
});

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: async (args, api, options) => {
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
