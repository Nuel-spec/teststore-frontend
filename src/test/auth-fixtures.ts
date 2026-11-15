import type { User } from '../features/auth/contracts';

export function mockTokens(role: User['role'] = 'customer') {
  const prefix =
    role === 'administrator'
      ? 'a'
      : role === 'seller'
        ? 's'
        : role === 'support'
          ? 'u'
          : role === 'finance'
            ? 'f'
            : 'c';
  return {
    data: {
      accessToken: prefix.repeat(43),
      refreshToken: 'r'.repeat(43),
      tokenType: 'Bearer',
      expiresIn: 900,
    },
  };
}
export function mockUser(role: User['role'] = 'customer') {
  return {
    data: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'person@example.test',
      name: 'Test Customer',
      role,
      verified: true,
    },
  };
}
