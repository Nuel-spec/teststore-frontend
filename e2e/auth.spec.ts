import { test, expect, signIn } from './fixtures';

test('guest deep link, role denial, and safe sign out', async ({ page }) => {
  await page.goto('/admin/orders');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fadmin%2Forders/);
  await page.getByLabel('Email address').fill('customer@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Access denied' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Return to storefront' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.goto('/seller/products');
  await expect(
    page.getByRole('heading', { name: 'Sign in to your account' }),
  ).toBeVisible();
});

test('signup, verification, and password recovery use documented bodies', async ({
  page,
}) => {
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Test Customer');
  await page.getByLabel('Email address').fill('person@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  const request = page.waitForRequest('**/api/v1/auth/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  expect((await request).postDataJSON()).toEqual({
    name: 'Test Customer',
    email: 'person@example.test',
    password: 'Synthetic password 123!',
  });
  await expect(page.getByRole('status')).toContainText('Account created');
  await page.getByRole('link', { name: 'Enter verification token' }).click();
  await page.getByLabel('Email token').fill('v'.repeat(43));
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(page.getByRole('status')).toContainText('Email verified');
  await page.goto('/forgot-password');
  await page.getByLabel('Email address').fill('person@example.test');
  await page.getByRole('button', { name: 'Send reset email' }).click();
  await expect(page.getByRole('status')).toContainText(
    'If an eligible account exists',
  );
  await page.goto('/reset-password');
  await page.getByLabel('Email token').fill('r'.repeat(43));
  await page.getByLabel('New password').fill('New synthetic password 456!');
  await page
    .getByRole('button', { name: 'Reset password', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Password reset');
});

test('shows errors and keeps forms accessible at narrow widths', async ({
  page,
}, info) => {
  await page.route('**/api/v1/auth/login', (route) =>
    route.fulfill({ status: 429, json: { error: { code: 'RATE_LIMITED' } } }),
  );
  await page.goto('/login');
  await page.screenshot({
    path: info.outputPath('auth-layout.png'),
    fullPage: true,
  });
  await page.getByLabel('Email address').fill('person@example.test');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Use at least 12 characters',
  );
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
    'type',
    'text',
  );
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Wait 15 minutes');
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath('auth-mobile.png'),
    fullPage: true,
  });
});

test('memory-only session ends on reload and rejects external return paths', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/admin');
  // A full navigation creates a fresh document and intentionally drops credentials.
  await expect(
    page.getByRole('heading', { name: 'Sign in to your account' }),
  ).toBeVisible();
  await page.goto('/login?returnTo=https://evil.example');
  await page.getByLabel('Email address').fill('admin@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');
});

test('signed-in header fits at 320px with a long account name', async ({
  page,
}) => {
  await page.route('**/api/v1/me', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'synthetic-user',
          email: 'person@example.test',
          name: 'Customer'.repeat(12),
          role: 'customer',
          verified: true,
        },
      },
    }),
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await signIn(page, 'customer');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('seller account approval controls access even when the user role is customer', async ({
  page,
}) => {
  await page.goto('/seller/products');
  await page.getByLabel('Email address').fill('seller@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Products', exact: true }),
  ).toBeVisible();
  await page.route('**/api/v1/sellers/me/capabilities', (route) =>
    route.fulfill({
      json: {
        data: {
          sellerId: 'synthetic-seller',
          status: 'pending',
          canSell: false,
        },
      },
    }),
  );
  await page.getByRole('link', { name: 'TestStore home' }).first().click();
  await page
    .getByRole('navigation', { name: 'For sellers' })
    .getByRole('link', { name: 'Seller dashboard' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Seller approval pending' }),
  ).toBeVisible();
});
