import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import {
  CustomerServiceFixture,
  threadId,
  initialThread,
} from '../src/test/customer-service-fixtures';
import { mockUser } from '../src/test/auth-fixtures';
import { orderId } from '../src/test/checkout-fixtures';

async function install(page: Page, fixture: CustomerServiceFixture) {
  await page.route('**/api/v1/me', (route) =>
    route.fulfill({ json: mockUser() }),
  );
  await page.route(/\/api\/v1\/(orders|support)(?:\/|\?|$)/, async (route) => {
    const request = route.request();
    const reply = fixture.handle(
      request.method(),
      request.url(),
      new Headers(request.headers()),
      request.postDataJSON(),
    );
    await route.fulfill({ status: reply.status, json: reply.json });
  });
}
async function login(page: Page, path: string) {
  await page.goto(`/login?returnTo=${encodeURIComponent(path)}`);
  await page.getByLabel('Email address').fill('customer@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(path);
}
test('known-order tracking, payment receipt and support navigation work responsively', async ({
  page,
}, info) => {
  const fixture = new CustomerServiceFixture();
  await install(page, fixture);
  await login(page, `/orders/${orderId}`);
  await expect(
    page.getByRole('heading', { name: 'In progress' }),
  ).toBeVisible();
  await expect(page.getByText('Synthetic company estimate')).toBeVisible();
  await page.getByRole('button', { name: 'View receipt' }).click();
  await expect(
    page.getByRole('link', { name: 'Download JSON receipt' }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('order-tracking.png'),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole('link', { name: 'Chat with support' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your conversations' }),
  ).toBeVisible();
});
test('support sends persist, refresh recovers replies and closed conversations can be reopened', async ({
  page,
}, info) => {
  const fixture = new CustomerServiceFixture();
  fixture.threads[0] = { ...initialThread, status: 'closed' };
  await install(page, fixture);
  await login(page, `/support/${threadId}`);
  await expect(page.getByLabel('Your message')).toBeDisabled();
  await page.getByRole('button', { name: 'Reopen conversation' }).click();
  await expect(page.getByLabel('Your message')).toBeEnabled();
  await page
    .getByLabel('Your message')
    .fill('Please confirm the delivery details.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(
    page.getByRole('list', { name: 'Message history' }),
  ).toContainText('Please confirm the delivery details.');
  fixture.messages.push({
    ...fixture.messages[0]!,
    id: '9007199254740995',
    body: 'A persisted support reply.',
  });
  await page.getByRole('button', { name: 'Refresh messages' }).click();
  await expect(
    page.getByRole('list', { name: 'Message history' }),
  ).toContainText('A persisted support reply.');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('support-conversation.png'),
    fullPage: true,
  });
});
test('lost message responses retry once with the same client ID and no duplicate bubble', async ({
  page,
}) => {
  const fixture = new CustomerServiceFixture();
  await install(page, fixture);
  let lost = true;
  await page.route('**/api/v1/support/threads/*/messages', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const request = route.request();
    const reply = fixture.handle(
      request.method(),
      request.url(),
      new Headers(request.headers()),
      request.postDataJSON(),
    );
    if (lost) {
      lost = false;
      return route.abort('failed');
    }
    return route.fulfill({ status: reply.status, json: reply.json });
  });
  await login(page, `/support/${threadId}`);
  await page.getByLabel('Your message').fill('Recover this exact message.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(
    page.getByRole('button', { name: 'Retry same message' }),
  ).toBeVisible();
  await expect(page.getByLabel('Your message')).toBeDisabled();
  await page.getByRole('button', { name: 'Retry same message' }).click();
  await expect(page.getByLabel('Your message')).toBeEnabled();
  await expect(
    page
      .getByRole('list', { name: 'Message history' })
      .getByText('Recover this exact message.'),
  ).toHaveCount(1);
  const attempts = fixture.requests.filter(
    (request) => request.method === 'POST',
  );
  expect(attempts).toHaveLength(2);
  expect(attempts[0]?.body).toEqual(attempts[1]?.body);
});
test('message history uses exact decimal cursors across pages', async ({
  page,
}) => {
  const fixture = new CustomerServiceFixture();
  fixture.messages = Array.from({ length: 51 }, (_, index) => ({
    ...fixture.messages[0]!,
    id: String(9007199254740993n + BigInt(index)),
    body: `History message ${index + 1}`,
  }));
  await install(page, fixture);
  await login(page, `/support/${threadId}`);
  await page.getByRole('button', { name: 'Load more messages' }).click();
  await expect(
    page.getByText('History message 51', { exact: true }),
  ).toBeVisible();
  expect(
    fixture.requests.some((request) =>
      request.url.includes('after=9007199254741042'),
    ),
  ).toBe(true);
});
test('lookup validates keyboard input and reports missing history without invented orders', async ({
  page,
}) => {
  await page.goto('/');
  const trackOrder = page
    .locator('.hero-actions')
    .getByRole('link', { name: 'Track an order' });
  await expect(trackOrder).toBeVisible();
  await trackOrder.click();
  await expect(page).toHaveURL('/orders');
  await expect(
    page.getByText(/Full order history is not available yet/),
  ).toBeVisible();
  await page.getByLabel('Order ID').fill('bad-id');
  await page.getByRole('button', { name: 'View order' }).click();
  await expect(page.getByText(/Enter the order UUID/)).toBeVisible();
  await expect(page.getByLabel('Order ID')).toBeFocused();
  await page.goto('/support');
  await expect(
    page.getByRole('link', { name: 'Sign in to support' }),
  ).toBeVisible();
});
