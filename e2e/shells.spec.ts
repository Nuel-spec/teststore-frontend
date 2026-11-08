import { expect, test } from '@playwright/test';

for (const [path, title] of [
  ['/', 'Customer storefront'],
  ['/seller', 'Seller dashboard'],
  ['/admin', 'Admin dashboard'],
] as const) {
  test(`direct entry and reload: ${title}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(path);
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('area navigation and unknown route recovery', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Admin dashboard' }).click();
  await expect(page).toHaveURL('/admin');
  await page.goto('/missing');
  await page.getByRole('link', { name: 'Return to storefront' }).click();
  await expect(
    page.getByRole('heading', { name: 'Customer storefront' }),
  ).toBeVisible();
});
