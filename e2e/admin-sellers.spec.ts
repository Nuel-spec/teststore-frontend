import type { Page } from '@playwright/test';
import { test, expect, openPath } from './fixtures';
import {
  AdminSellersFixture,
  adminSeller,
  adminActorId,
} from '../src/test/admin-sellers-fixtures';
import type { Decision } from '../src/features/admin-sellers/contracts';

async function install(page: Page, fixture = new AdminSellersFixture()) {
  await page.route(/\/api\/v1\/admin\/sellers(?:\/|\?|$)/, async (route) => {
    const request = route.request();
    const body: unknown =
      request.method() === 'PATCH' ? request.postDataJSON() : undefined;
    const result = fixture.handle(
      request.method(),
      request.url(),
      new Headers(request.headers()),
      body,
    );
    await route.fulfill({ status: result.status, json: result.json });
  });
  return fixture;
}
const detail = `/admin/sellers/${adminSeller.id}`;
const saved =
  'Decision saved. The current application and audit history have been refreshed.';
async function review(page: Page, status: Decision['status'] = 'approved') {
  await expect(
    page.getByRole('button', { name: 'Review decision', exact: true }),
  ).toBeEnabled();
  await page.getByLabel('Decision', { exact: true }).selectOption(status);
  await page
    .getByLabel('I reviewed the current application and decision history.')
    .check();
  await page
    .getByRole('button', { name: 'Review decision', exact: true })
    .click();
  await expect(
    page.getByRole('group', { name: 'Confirm marketplace decision' }),
  ).toBeVisible();
}
async function confirm(page: Page) {
  await page
    .getByRole('button', { name: 'Confirm decision', exact: true })
    .click();
  await expect(page.getByText(saved, { exact: true })).toBeVisible();
}
async function screenshot(page: Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: test.info().outputPath(name), fullPage: true });
}

test('manual lifecycle requires acknowledgement and confirmation and keeps identity unverified', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/admin');
  await expect(
    page.getByRole('region', { name: 'Application page counts' }),
  ).toContainText('Pending1');
  await screenshot(page, 'm11-overview.png');
  await page
    .getByRole('link', { name: 'Review applications', exact: true })
    .click();
  await page
    .getByRole('link', { name: adminSeller.displayName, exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Review decision', exact: true })
    .click();
  await expect(
    page.getByText(
      'Confirm you reviewed the application and decision history.',
    ),
  ).toBeVisible();
  await review(page);
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(0);
  await page.getByRole('button', { name: 'Cancel decision' }).click();
  await expect(
    page.getByLabel('I reviewed the current application and decision history.'),
  ).not.toBeChecked();
  await review(page);
  await screenshot(page, 'm11-confirmation.png');
  await confirm(page);
  await expect(
    page.getByText(/Not started.*identity is not verified\./),
  ).toBeVisible();
  await expect(
    page.getByText(`Actor ID: ${adminActorId}`, { exact: true }),
  ).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute(
    'datetime',
    '2026-11-15T12:00:01.000Z',
  );
  await review(page, 'suspended');
  await confirm(page);
  await review(page, 'approved');
  await confirm(page);
  await review(page, 'suspended');
  await confirm(page);
  await review(page, 'rejected');
  await confirm(page);
  await expect(
    page.getByText(/Rejected applications cannot be reopened/),
  ).toBeVisible();
  expect(
    fixture.requests.filter((r) => r.method === 'PATCH').map((r) => r.body),
  ).toEqual(
    ['approved', 'suspended', 'approved', 'suspended', 'rejected'].map(
      (status, i) => ({
        status,
        reasonCode: 'manual_review',
        expectedVersion: i + 1,
      }),
    ),
  );
  expect(fixture.histories.get(adminSeller.id)).toHaveLength(5);
  await screenshot(page, 'm11-audit.png');
});

test('cursor pages and page-local filters retain review origin without sending invented filters', async ({
  page,
}) => {
  const fixture = new AdminSellersFixture();
  fixture.sellers = Array.from({ length: 51 }, (_, i) => ({
    ...adminSeller,
    id: `77777777-7777-4777-8777-${i.toString().padStart(12, '0')}`,
    displayName: `Synthetic shop ${i}`,
  }));
  await install(page, fixture);
  await openPath(page, '/admin/verification?status=all');
  await page.getByRole('link', { name: 'Next application page' }).click();
  await expect(
    page.getByRole('link', { name: 'Synthetic shop 50', exact: true }),
  ).toBeVisible();
  const source = new URL(page.url()).search;
  await page.getByLabel('Status on this page').selectOption('approved');
  await expect(
    page.getByText(/No matching applications on this page/),
  ).toBeVisible();
  await page.getByLabel('Status on this page').selectOption('all');
  await page
    .getByRole('link', { name: 'Synthetic shop 50', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Back to applications' }),
  ).toHaveAttribute('href', `/admin/verification${source}`);
  await page.getByRole('link', { name: 'Back to applications' }).click();
  await expect(page.getByLabel('Status on this page')).toHaveValue('all');
  expect(
    fixture.requests
      .filter((r) => new URL(r.url).pathname === '/api/v1/admin/sellers')
      .every((r) =>
        [...new URL(r.url).searchParams.keys()].every((k) => k === 'after'),
      ),
  ).toBe(true);
});

test('stale decisions lock until explicit read recovery and lost responses never replay a mutation', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, detail);
  await review(page);
  fixture.applyDecision(adminSeller.id, 'approved');
  await page.getByRole('button', { name: 'Confirm decision' }).click();
  await expect(page.getByText(/Further decisions are locked/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review decision', exact: true }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Refresh application and history' })
    .click();
  await expect(
    page.getByLabel('I reviewed the current application and decision history.'),
  ).not.toBeChecked();
  await review(page, 'suspended');
  fixture.loseNext = true;
  await page.getByRole('button', { name: 'Confirm decision' }).click();
  await expect(page.getByText(/Further decisions are locked/)).toBeVisible();
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2);
  await page
    .getByRole('button', { name: 'Refresh application and history' })
    .click();
  await expect(
    page.getByText(
      'Current application and history loaded. Review them before starting a new decision.',
    ),
  ).toBeVisible();
  await expect(page.getByText('Version 3', { exact: true })).toBeVisible();
  expect(fixture.histories.get(adminSeller.id)).toHaveLength(2);
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2);
});

test('self-decisions and non-admin access are blocked and revoked permission removes profile data', async ({
  page,
}) => {
  const fixture = new AdminSellersFixture();
  fixture.sellers[0]!.userId = adminActorId;
  await install(page, fixture);
  await openPath(page, detail);
  await expect(
    page.getByText('You cannot decide your own seller application.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review decision', exact: true }),
  ).toHaveCount(0);
  fixture.allowed = false;
  await page
    .getByRole('button', { name: 'Refresh application and history' })
    .click();
  await expect(
    page.getByText(/Administrator permission is required/),
  ).toBeVisible();
  await expect(page.getByText(adminSeller.phone, { exact: true })).toHaveCount(
    0,
  );
  const before = fixture.requests.length;
  await page.goto(detail);
  await page.getByLabel('Email address').fill('customer@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Access denied' }),
  ).toBeVisible();
  expect(fixture.requests).toHaveLength(before);
});

test('audit failures block decisions and invalid links make no application requests', async ({
  page,
}) => {
  const fixture = new AdminSellersFixture();
  fixture.auditError = 'REQUEST_FAILED';
  await install(page, fixture);
  await openPath(page, detail);
  await expect(
    page.getByRole('heading', { name: 'Decision history' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review decision', exact: true }),
  ).toBeDisabled();
  fixture.auditError = null;
  await page
    .getByRole('button', { name: 'Refresh application and history' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Review decision', exact: true }),
  ).toBeEnabled();
  const before = fixture.requests.length;
  await openPath(page, '/admin/sellers/not-a-uuid');
  await expect(
    page.getByText('This application detail link is invalid.'),
  ).toBeVisible();
  await openPath(page, '/admin/sellers?after=');
  await expect(
    page.getByText(
      'This application list link has an invalid cursor or status.',
    ),
  ).toBeVisible();
  expect(fixture.requests).toHaveLength(before);
});

test('320px profile and audit wrap long values and keyboard review stays usable', async ({
  page,
}) => {
  const fixture = new AdminSellersFixture();
  fixture.sellers[0]!.displayName = 'Synthetic'.repeat(11);
  fixture.sellers[0]!.businessName = 'Business'.repeat(18);
  fixture.applyDecision(adminSeller.id, 'approved');
  await install(page, fixture);
  await page.setViewportSize({ width: 320, height: 740 });
  await openPath(page, detail);
  const checkbox = page.getByLabel(
    'I reviewed the current application and decision history.',
  );
  await expect(checkbox).toBeEnabled();
  await checkbox.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('group', { name: 'Confirm marketplace decision' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole('link', { name: 'Storefront', exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await screenshot(page, 'm11-review-320.png');
});
