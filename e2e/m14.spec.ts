import type { Page } from '@playwright/test';
import { test, expect, openPath } from './fixtures';
import { M14Fixture, m14Ids } from '../src/test/m14-fixtures';
async function install(page: Page, f = new M14Fixture()) {
  await page.route(
    /\/api\/v1\/(support\/threads|admin\/(banners|reviews|marketing|notifications))(?:.*)/,
    async (route) => {
      const r = route.request();
      const body: unknown = r.method() === 'GET' ? undefined : r.postDataJSON();
      const result = f.handle(
        r.method(),
        r.url(),
        new Headers(r.headers()),
        body,
      );
      await route.fulfill({ status: result.status, json: result.json });
    },
  );
  return f;
}
async function review(
  page: Page,
  name: string,
  values: Record<string, string> = {},
) {
  const f = page.getByRole('form', { name, exact: true });
  await expect(f.getByRole('button')).toBeEnabled();
  for (const [label, value] of Object.entries(values)) {
    const combo = f.getByRole('combobox', { name: label, exact: true });
    if (await combo.count()) await combo.selectOption(value);
    else await f.getByLabel(label, { exact: true }).fill(value);
  }
  const check = f.getByRole('checkbox');
  if (await check.count()) {
    await check.focus();
    await page.keyboard.press('Space');
  }
  await f.getByRole('button').click();
}
async function confirm(page: Page) {
  await page
    .getByRole('button', { name: 'Confirm content operation', exact: true })
    .click();
}
async function saved(page: Page) {
  await expect(
    page.getByText('Operation recorded. Current records refreshed.', {
      exact: true,
    }),
  ).toBeVisible();
}
async function screenshot(page: Page, name: string) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: test.info().outputPath(name), fullPage: true });
}
test('support role uses shared queue, replies and confirmed assignment-close-reopen', async ({
  page,
  isMobile,
}) => {
  const f = await install(page);
  await openPath(page, `/staff/support/${m14Ids.thread}`);
  if (isMobile) {
    await page.getByRole('button', { name: 'Open support navigation' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
  } else {
    await expect(
      page.getByRole('navigation', { name: 'Support navigation' }),
    ).toBeVisible();
  }
  await expect(
    page.getByText('Synthetic customer question', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send reply' })).toBeEnabled();
  await page.getByLabel('Reply', { exact: true }).fill('Synthetic staff reply');
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.getByText(/Reply saved/)).toBeVisible();
  await review(page, 'Conversation change', {
    'Conversation status': 'closed',
    'Assigned staff ID (blank means unassigned)': m14Ids.actor,
  });
  await page
    .getByRole('button', { name: 'Cancel operation', exact: true })
    .click();
  expect(f.threads[0]?.status).toBe('open');
  await review(page, 'Conversation change', {
    'Conversation status': 'closed',
    'Assigned staff ID (blank means unassigned)': m14Ids.actor,
  });
  await page
    .getByRole('button', { name: 'Confirm conversation change', exact: true })
    .click();
  await expect(page.getByText(/Current conversation loaded/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send reply' })).toBeDisabled();
  await review(page, 'Conversation change', { 'Conversation status': 'open' });
  await page
    .getByRole('button', { name: 'Confirm conversation change', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Send reply' })).toBeEnabled();
  expect(f.threads[0]?.version).toBe(3);
  await screenshot(page, 'm14-support.png');
});
test('lost staff reply repeats identical clientId and stale decision requires fresh review', async ({
  page,
}) => {
  const f = await install(page);
  await openPath(page, `/admin/support/${m14Ids.thread}`);
  await expect(page.getByRole('button', { name: 'Send reply' })).toBeEnabled();
  await page
    .getByLabel('Reply', { exact: true })
    .fill('Synthetic recovered reply');
  f.loseNext = true;
  await page.getByRole('button', { name: 'Send reply' }).click();
  await page
    .getByRole('button', { name: 'Retry same reply', exact: true })
    .click();
  await expect(page.getByText(/Reply saved/)).toBeVisible();
  const posts = f.requests.filter((r) => r.method === 'POST');
  expect(posts).toHaveLength(2);
  expect(posts[0]?.body).toEqual(posts[1]?.body);
  expect(f.messages).toHaveLength(2);
  await review(page, 'Conversation change', {
    'Conversation status': 'closed',
  });
  f.threads[0]!.version++;
  await page
    .getByRole('button', { name: 'Confirm conversation change', exact: true })
    .click();
  await expect(page.getByText(/Further operations are locked/)).toBeVisible();
  await page
    .getByRole('button', { name: 'Refresh conversation', exact: true })
    .click();
  await expect(
    page.getByRole('button', {
      name: 'Review conversation change',
      exact: true,
    }),
  ).toBeEnabled();
  await expect(page.getByRole('checkbox')).not.toBeChecked();
});
test('queue cursors and exact message offsets preserve page-limited filters', async ({
  page,
}) => {
  const f = new M14Fixture(),
    t = f.threads[0]!;
  f.threads = Array.from({ length: 51 }, (_, i) => ({
    ...t,
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${(i + 1).toString().padStart(12, '0')}`,
    subject: `Synthetic thread ${i + 1}`,
  }));
  const m = f.messages[0]!;
  f.messages = Array.from({ length: 51 }, (_, i) => ({
    ...m,
    id: (9007199254740993n + BigInt(i)).toString(),
    body: `Synthetic message ${i + 1}`,
  }));
  await install(page, f);
  await openPath(page, `/admin/support/${m14Ids.thread}`);
  await page.getByRole('button', { name: 'Load more messages' }).click();
  await expect(
    page.getByText('Synthetic message 51', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Next queue page', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Synthetic thread 51', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'First queue page', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Synthetic thread 1', exact: true }),
  ).toBeVisible();
});
test('banner replacement confirms publication and preserves explicit UTC schedule', async ({
  page,
}) => {
  const f = await install(page);
  await openPath(page, `/admin/content?edit=${m14Ids.banner}`);
  await review(page, 'Banner replacement', {
    'Banner title': 'Synthetic scheduled promotion',
    'Banner status': 'published',
    'Starts at (UTC, optional)': '2026-11-01T00:00',
    'Ends at (UTC, exclusive, optional)': '2026-12-01T00:00',
  });
  expect(f.banners[0]?.status).toBe('draft');
  await confirm(page);
  await saved(page);
  expect(f.banners[0]?.status).toBe('published');
  expect(f.banners[0]?.startsAt).toBe('2026-11-01T00:00:00Z');
  await screenshot(page, 'm14-banners.png');
});
test('negative review approval and reasoned rejection use fresh versions', async ({
  page,
}) => {
  const f = await install(page);
  await openPath(page, '/admin/content/reviews');
  await review(page, `Moderation ${m14Ids.review}`);
  await confirm(page);
  await saved(page);
  expect(f.reviews[0]?.status).toBe('approved');
  await review(page, `Moderation ${m14Ids.review}`, {
    Decision: 'rejected',
    'Moderation reason': 'personal_data',
  });
  await confirm(page);
  await saved(page);
  expect(f.reviews[0]?.status).toBe('rejected');
  expect(f.reviews[0]?.version).toBe(3);
  await screenshot(page, 'm14-moderation.png');
});
test('campaign creation recovery preserves immutable content and dispatch freezes only once', async ({
  page,
}) => {
  const f = await install(page);
  await openPath(page, '/admin/content/campaigns');
  await review(page, 'Campaign creation', {
    'Campaign subject': 'Synthetic campaign',
    'Campaign message': 'Plain campaign content.',
  });
  f.loseNext = true;
  await confirm(page);
  await page
    .getByRole('button', { name: 'Retry same campaign creation', exact: true })
    .click();
  await expect(
    page.getByRole('heading', {
      name: `Campaign ${m14Ids.campaign}`,
      exact: true,
    }),
  ).toBeVisible();
  expect(f.creations.size).toBe(1);
  await review(page, 'Campaign dispatch');
  expect(f.dispatches).toBe(0);
  await confirm(page);
  await saved(page);
  expect(f.dispatches).toBe(1);
  await expect(
    page.getByRole('form', { name: 'Campaign dispatch', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText('pending: 2', { exact: true })).toBeVisible();
  await screenshot(page, 'm14-campaign.png');
});
test('suppression and metadata avoid payloads, fake audit feeds and role-management controls', async ({
  page,
}) => {
  const f = await install(page);
  await openPath(page, '/admin/content/suppressions');
  await review(page, 'Recipient suppression', {
    'User ID to suppress': m14Ids.owner,
  });
  await page
    .getByRole('button', { name: 'Cancel operation', exact: true })
    .click();
  expect(f.suppressed.size).toBe(0);
  await review(page, 'Recipient suppression', {
    'User ID to suppress': m14Ids.owner,
  });
  await confirm(page);
  await expect(page.getByText(/Suppression acknowledged/)).toBeVisible();
  await openPath(page, `/admin/content/email-jobs?id=${m14Ids.email}`);
  await expect(page.getByText(/SYNTHETIC_FIXTURE/)).toBeVisible();
  await expect(page.getByRole('button', { name: /resend/i })).toHaveCount(0);
  await openPath(page, '/admin/audit-log');
  await expect(
    page.getByRole('heading', { name: 'Available resource histories' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /export/i })).toHaveCount(0);
  await screenshot(page, 'm14-audit.png');
  await openPath(page, '/admin/staff');
  await expect(
    page.getByRole('heading', { name: 'Staff management unavailable' }),
  ).toBeVisible();
});
test('320px support and campaign text stays plain, wraps and supports keyboard confirmation', async ({
  page,
}) => {
  const f = new M14Fixture();
  f.threads[0]!.subject = 'Synthetic ' + 'long'.repeat(40);
  f.messages[0]!.body = '<img src=x onerror=alert(1)> ' + 'long'.repeat(100);
  await install(page, f);
  await page.setViewportSize({ width: 320, height: 760 });
  await openPath(page, `/admin/support/${m14Ids.thread}`);
  await expect(
    page.getByText(f.messages[0]!.body, { exact: true }),
  ).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  await review(page, 'Conversation change', {
    'Conversation status': 'closed',
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await screenshot(page, 'm14-support-320.png');
});

test('published storefront promotion uses public content and safe internal target', async ({
  page,
}) => {
  const f = new M14Fixture();
  await page.route('**/api/v1/banners*', (route) =>
    route.fulfill({
      json: {
        data: {
          items: [{ ...f.banners[0], status: 'published' }],
          nextCursor: null,
        },
      },
    }),
  );
  await page.goto('/');
  await expect(
    page.getByRole('link', {
      name: 'Explore Synthetic homepage banner',
      exact: true,
    }),
  ).toHaveAttribute('href', `/products/${m14Ids.product}`);
  await expect(
    page.getByRole('button', {
      name: 'Confirm content operation',
      exact: true,
    }),
  ).toHaveCount(0);
});
