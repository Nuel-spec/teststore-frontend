import { expect, test, openPath } from './fixtures';

const sellerSections: Record<string, string> = {
  Settings: 'Business profile',
  Products: 'Your products',
  Inventory: 'Inventory levels',
  Orders: 'Your order portions',
  Earnings: 'Statement balances',
  Payments: 'Your payouts',
};
const sellerTitles: Record<string, string> = {
  Settings: 'Store settings',
  Earnings: 'Earnings & payouts',
};
const adminTitles: Record<string, string> = {
  Sellers: 'Seller management',
  Content: 'Storefront content',
  Support: 'Support inbox',
  'Audit log': 'Audit history',
};
const adminSections: Record<string, string> = {
  Catalogue: 'Catalogue products',
  Content: 'Homepage banners',
  Support: 'Conversations',
  'Staff & roles': 'Staff management unavailable',
  'Audit log': 'Available resource histories',
  Finance: 'Payout requests',
  Reports: 'Report filters',
  Orders: 'Look up an order',
  Delivery: 'Look up an order',
  Returns: 'Return requests',
  Sellers: 'Seller applications',
  'Application review': 'Manual review queue',
};

for (const area of ['Seller', 'Admin']) {
  test(`${area} navigation reaches every section`, async ({
    page,
    isMobile,
  }) => {
    await openPath(page, `/${area.toLowerCase()}`);
    const trigger = page.getByRole('button', {
      name: `Open ${area.toLowerCase()} navigation`,
    });
    if (isMobile) await trigger.click();
    const navigation = page.getByRole('navigation', {
      name: isMobile ? `${area} mobile navigation` : `${area} navigation`,
      exact: true,
    });
    const labels = await navigation.getByRole('link').allTextContents();
    for (const label of labels.slice(1)) {
      await navigation.getByRole('link', { name: label, exact: true }).click();
      await expect(
        page.getByRole('heading', {
          level: 1,
          name:
            area === 'Seller'
              ? (sellerTitles[label] ?? label)
              : (adminTitles[label] ?? label),
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole('heading', {
          level: 2,
          name:
            area === 'Seller'
              ? (sellerSections[label] ?? `Coming soon: ${label}`)
              : (adminSections[label] ?? `Coming soon: ${label}`),
        }),
      ).toBeVisible();
      if (isMobile) {
        await expect(page.getByRole('dialog')).not.toBeVisible();
        await expect(page.locator('#main-content')).toBeFocused();
        await trigger.click();
      }
      await expect(
        navigation.getByRole('link', { name: label, exact: true }),
      ).toHaveAttribute('aria-current', 'page');
      await expect(
        navigation.getByRole('link', { name: 'Overview', exact: true }),
      ).not.toHaveAttribute('aria-current');
    }
    if (isMobile) await page.keyboard.press('Escape');
  });
}

test('mobile drawer traps focus, supports Escape, restores focus and scrolling', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Drawer is a narrow-screen interaction.');
  await openPath(page, '/admin');
  const trigger = page.getByRole('button', { name: 'Open admin navigation' });
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: 'admin navigation' });
  const close = page.getByRole('button', { name: 'Close admin navigation' });
  await expect(drawer).toBeVisible();
  await expect(close).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  await page.keyboard.press('Shift+Tab');
  await expect(drawer.getByRole('link', { name: 'Audit log' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  await trigger.click();
  await drawer.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(drawer).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  const viewport = page.viewportSize()!;
  await page.mouse.click(viewport.width - 4, viewport.height / 2);
  await expect(drawer).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test('mobile category navigation closes after selection', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Drawer is a narrow-screen interaction.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Open store navigation' }).click();
  await page
    .getByRole('navigation', { name: 'Mobile categories' })
    .getByRole('link', { name: 'Electronics', exact: true })
    .click();
  await expect(page).toHaveURL('/categories/electronics');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Electronics' }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.locator('#main-content')).toBeFocused();
});

test('resizing to desktop closes the drawer and restores scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPath(page, '/seller');
  await page.getByRole('button', { name: 'Open seller navigation' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  await expect(
    page.getByRole('navigation', { name: 'Seller navigation', exact: true }),
  ).toBeVisible();
});

for (const path of ['/', '/seller/products', '/admin/orders']) {
  test(`layout fits at 320px and tablet widths: ${path}`, async ({ page }) => {
    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await openPath(page, path);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });
}

test('keyboard skip link reaches the main landmark', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Great products, closer to home.' }),
  ).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
});
