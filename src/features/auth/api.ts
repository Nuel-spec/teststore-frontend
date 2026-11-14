import { baseApi, rawBaseQuery } from '../../shared/api/base-api';
import { AuthCredentials } from './credentials';
import { userSchema, acceptedResponseSchema } from './contracts';
import type { LoginInput, User } from './contracts';

const invalidResponse = {
  status: 'CUSTOM_ERROR' as const,
  error: 'Unexpected authentication response. Please try again.',
};

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation<null, LoginInput>({
      async queryFn(input, api) {
        const session = api.extra;
        if (!(session instanceof AuthCredentials))
          return { error: invalidResponse };
        session.clear();
        const result = await rawBaseQuery(
          { url: '/api/v1/auth/login', method: 'POST', body: input },
          api,
          {},
        );
        if (result.error)
          return {
            error:
              result.error.status === 'PARSING_ERROR'
                ? invalidResponse
                : result.error,
          };
        // Token pairs never enter mutation results, Redux state, or DevTools.
        if (!session.install(result.data)) return { error: invalidResponse };
        return { data: null };
      },
    }),
    me: build.query<User, void>({
      async queryFn(_input, _api, _options, baseQuery) {
        const result = await baseQuery('/api/v1/me');
        if (result.error) return { error: result.error };
        const response = result.data;
        const parsed = userSchema.safeParse(
          typeof response === 'object' &&
            response !== null &&
            'data' in response
            ? response.data
            : undefined,
        );
        return parsed.success
          ? { data: parsed.data }
          : { error: invalidResponse };
      },
      keepUnusedDataFor: 0,
    }),
    register: build.mutation<User, LoginInput & { name: string }>({
      query: (body) => ({ url: '/api/v1/auth/register', method: 'POST', body }),
      transformResponse: (response: unknown) =>
        userSchema.parse(
          typeof response === 'object' &&
            response !== null &&
            'data' in response
            ? response.data
            : undefined,
        ),
    }),
    requestVerification: build.mutation<
      { status: 'accepted' },
      { email: string }
    >({
      transformResponse: (response: unknown) =>
        acceptedResponseSchema.parse(response).data,
      query: (body) => ({
        url: '/api/v1/auth/verification/request',
        method: 'POST',
        body,
      }),
    }),
    forgotPassword: build.mutation<{ status: 'accepted' }, { email: string }>({
      transformResponse: (response: unknown) =>
        acceptedResponseSchema.parse(response).data,
      query: (body) => ({
        url: '/api/v1/auth/password/forgot',
        method: 'POST',
        body,
      }),
    }),
    verifyEmail: build.mutation<null, { token: string }>({
      query: (body) => ({
        url: '/api/v1/auth/verify-email',
        method: 'POST',
        body,
      }),
    }),
    resetPassword: build.mutation<null, { token: string; password: string }>({
      query: (body) => ({
        url: '/api/v1/auth/password/reset',
        method: 'POST',
        body,
      }),
    }),
    logout: build.mutation<null, void>({
      query: () => ({ url: '/api/v1/auth/logout', method: 'POST' }),
    }),
  }),
});
