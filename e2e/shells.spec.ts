import { expect, test, openPath } from './fixtures';

for (const [path, title] of [
  ['/', 'Great products, closer to home.'],
  ['/seller', 'Seller dashboard'],
  ['/admin', 'Admin dashboard'],
] as const) {
  test(`direct entry and reload: ${title}`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openPath(page, path);
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    await page.reload();
    if (path !== '/') {
      await expect(
        page.getByRole('heading', { name: 'Sign in to your account' }),
      ).toBeVisible();
      await page
        .getByLabel('Email address')
        .fill(`${path.slice(1)}@example.test`);
      await page
        .getByLabel('Password', { exact: true })
        .fill('Synthetic password 123!');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    }
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath('layout.png'),
      fullPage: true,
    });
  });
}

test('unknown route recovery', async ({ page }) => {
  await page.goto('/missing');
  await page.getByRole('link', { name: 'Return to storefront' }).click();
  await expect(
    page.getByRole('heading', { name: 'Great products, closer to home.' }),
  ).toBeVisible();
});
