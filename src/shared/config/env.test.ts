import { environmentSchema } from './env';

it('uses a safe local placeholder when the API origin is not configured', () => {
  expect(environmentSchema.parse({}).VITE_API_BASE_URL).toBe('/api');
});

it.each(['https://api.example.com', '/api', 'http://localhost:3000'])(
  'accepts %s',
  (value) => {
    expect(
      environmentSchema.safeParse({ VITE_API_BASE_URL: value }).success,
    ).toBe(true);
  },
);

it.each([
  '',
  'javascript:alert(1)',
  '//external.example',
  'https://api.example.com?token=secret',
  'https://user:password@api.example.com',
  'https://',
  '/api path',
])('rejects invalid API URL %s', (value) => {
  expect(
    environmentSchema.safeParse({ VITE_API_BASE_URL: value }).success,
  ).toBe(false);
});
