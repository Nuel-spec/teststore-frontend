import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import {
  SellerProfileFixture,
  sellerProfile,
} from '../src/test/seller-profile-fixtures';

async function install(page: Page, fixture: SellerProfileFixture) {
  await page.route(/\/api\/v1\/sellers(?:\/|\?|$)/, async (route) => {
    const request = route.request();
    const reply = fixture.handle(
      request.method(),
      new URL(request.url()).pathname,
      new Headers(request.headers()),
      request.postDataJSON(),
    );
    await route.fulfill({ status: reply.status, json: reply.json });
  });
}
async function login(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel('Email address').fill('customer@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(path);
}
test('individual application, pending status and approval boundaries work on desktop/mobile', async ({
  page,
}, info) => {
  const fixture = new SellerProfileFixture();
  await install(page, fixture);
  await login(page, '/seller/apply');
  await page.getByLabel('Store display name').fill('Synthetic Shop');
  await page.getByLabel('Phone number').fill('+2348000000000');
  await page.getByRole('button', { name: 'Submit seller application' }).click();
  await expect(
    page.getByRole('heading', { name: 'Application pending' }),
  ).toBeVisible();
  await expect(
    page.getByText('Identity: not started · not verified'),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('seller-application.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole('link', { name: 'View profile & settings' }).click();
  await expect(page.getByText('Synthetic Shop')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Seller settings' })
    .getByRole('link', { name: 'Verification', exact: true })
    .click();
  await expect(
    page.getByRole('heading', {
      name: 'Identity verification is not available',
    }),
  ).toBeVisible();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Seller', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Seller approval pending' }),
  ).toBeVisible();
});
test('business validation supports keyboard entry and submits only documented fields', async ({
  page,
}) => {
  const fixture = new SellerProfileFixture();
  await install(page, fixture);
  await login(page, '/seller/apply');
  await page.getByLabel('Seller type').selectOption('business');
  await page.getByLabel('Store display name').fill('Synthetic Business Shop');
  await page.getByLabel('Phone number').fill('+2348000000000');
  await page.getByRole('button', { name: 'Submit seller application' }).click();
  await expect(page.getByText('Enter the business name.')).toBeVisible();
  await expect(page.getByLabel('Business name')).toBeFocused();
  await page.keyboard.type('Synthetic Business');
  await page.getByRole('button', { name: 'Submit seller application' }).click();
  await expect(
    page.getByRole('heading', { name: 'Application pending' }),
  ).toBeVisible();
  expect(
    fixture.requests.find((request) => request.method === 'POST')?.body,
  ).toEqual({
    sellerType: 'business',
    displayName: 'Synthetic Business Shop',
    businessName: 'Synthetic Business',
    phone: '+2348000000000',
  });
});
test('approved profile is read-only and security uses email reset without collecting identity', async ({
  page,
}, info) => {
  const fixture = new SellerProfileFixture();
  fixture.profile = { ...sellerProfile };
  await install(page, fixture);
  await login(page, '/seller/settings/profile');
  await expect(page.getByText('Synthetic Store')).toBeVisible();
  await expect(
    page.getByText(/Profile editing is not available/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(
    0,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('seller-settings.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole('navigation', { name: 'Seller settings' })
    .getByRole('link', { name: 'Security', exact: true })
    .click();
  await expect(page.getByText('Email verified', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Reset password', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Forgot your password?' }),
  ).toBeVisible();
  expect(fixture.requests.some((request) => request.method !== 'GET')).toBe(
    false,
  );
});
test('lost application receipt is recovered through reads rather than another submission', async ({
  page,
}) => {
  const fixture = new SellerProfileFixture();
  await install(page, fixture);
  await page.route('**/api/v1/sellers', async (route) => {
    const request = route.request();
    fixture.handle(
      request.method(),
      new URL(request.url()).pathname,
      new Headers(request.headers()),
      request.postDataJSON(),
    );
    await route.abort('failed');
  });
  await login(page, '/seller/apply');
  await page.getByLabel('Store display name').fill('Recovered Shop');
  await page.getByLabel('Phone number').fill('+2348000000000');
  await page.getByRole('button', { name: 'Submit seller application' }).click();
  await expect(
    page.getByRole('heading', { name: 'Application pending' }),
  ).toBeVisible();
  expect(
    fixture.requests.filter((request) => request.method === 'POST'),
  ).toHaveLength(1);
});
test('approval can be refreshed without claiming identity verification', async ({
  page,
}) => {
  const fixture = new SellerProfileFixture();
  fixture.profile = { ...sellerProfile, status: 'pending' };
  await install(page, fixture);
  await login(page, '/seller/apply');
  await expect(
    page.getByRole('heading', { name: 'Application pending' }),
  ).toBeVisible();
  fixture.profile.status = 'approved';
  await page
    .getByRole('button', { name: 'Refresh application status' })
    .click();
  await expect(
    page.getByRole('link', { name: 'Open seller workspace' }),
  ).toBeVisible();
  await expect(
    page.getByText('Identity: not started · not verified'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open seller workspace' }).click();
  await expect(
    page.getByRole('heading', { name: 'Seller dashboard' }),
  ).toBeVisible();
});
