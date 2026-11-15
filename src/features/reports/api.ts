import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { z } from 'zod';
import { columns, querySchema, parseReport } from './contracts';
import type { Query, Report } from './contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Report response could not be confirmed.',
};
const errorSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
export function reportError(error: unknown) {
  const p = errorSchema.safeParse(error);
  const code = p.success ? p.data.data?.error.code : undefined;
  return code === 'EXPORT_TOO_LARGE'
    ? 'Export exceeds 5,000 rows. Narrow the period; no partial CSV was downloaded.'
    : code === 'REPORT_TOO_LARGE'
      ? 'Current balances exceed the 5,000-position limit. No incomplete total is shown.'
      : code === 'FORBIDDEN'
        ? 'Administrator or finance permission is required.'
        : code === 'INVALID_INPUT'
          ? 'Use a valid provider, UTC range of at most 31 days and report cursor.'
          : code === 'RATE_LIMITED'
            ? 'Too many report requests. Wait before trying again.'
            : 'The report could not be confirmed. Refresh without assuming a zero total.';
}
function safe(error: FetchBaseQueryError): FetchBaseQueryError {
  const p = errorSchema.safeParse(error);
  return typeof error.status === 'number'
    ? {
        status: error.status,
        data: {
          error: {
            code: p.success ? p.data.data?.error.code : 'REQUEST_FAILED',
          },
        },
      }
    : invalid;
}
export const reportsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    report: build.query<Report, Query & { scope: string }>({
      async queryFn(args, api, _options, request) {
        if (!(api.extra instanceof BearerCredentials) || !api.extra.accessToken)
          return { error: invalid };
        const input = querySchema.safeParse(args);
        if (!input.success) return { error: invalid };
        const { kind, ...params } = input.data;
        const r = await request({
          url: `/api/v1/admin/reports/${kind}`,
          params: { ...params, format: 'json' },
        });
        if (r.error) return { error: safe(r.error) };
        const data = parseReport(r.data, input.data);
        return data ? { data } : { error: invalid };
      },
      keepUnusedDataFor: 0,
    }),
    csv: build.mutation<string, Query & { scope: string }>({
      async queryFn(args, api, _options, request) {
        if (!(api.extra instanceof BearerCredentials) || !api.extra.accessToken)
          return { error: invalid };
        const p = querySchema.safeParse({ ...args, after: undefined });
        if (!p.success) return { error: invalid };
        const { kind, provider, from, to } = p.data;
        const r = await request({
          url: `/api/v1/admin/reports/${kind}`,
          params: { provider, from, to, format: 'csv' },
          responseHandler: async (response) =>
            response.ok &&
            response.headers.get('content-type')?.startsWith('text/csv')
              ? response.text()
              : response.json(),
        });
        if (r.error) return { error: safe(r.error) };
        return typeof r.data === 'string' &&
          r.data.startsWith(
            columns[kind].map((c) => `"${c}"`).join(',') + '\r\n',
          )
          ? { data: r.data }
          : { error: invalid };
      },
    }),
  }),
});
