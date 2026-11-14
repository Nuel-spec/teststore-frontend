import { test, expect } from './fixtures';
import { mockCategories, mockProduct } from '../src/test/catalogue-fixtures';

test('search, exact price filters, sorting and pagination survive reload and back', async ({
  page,
}, info) => {
  const queries: URLSearchParams[] = [];
  await page.route(/\/api\/v1\/products(?:\?|$)/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    queries.push(q);
    return route.fulfill({
      json: {
        data: {
          items: [mockProduct],
          page: Number(q.get('page') ?? 1),
          limit: Number(q.get('limit') ?? 12),
          hasMore: q.get('page') !== '2',
        },
      },
    });
  });
  await page.goto('/');
  await page
    .getByRole('search', { name: 'Product search' })
    .getByLabel('Search product names')
    .fill('wireless');
  await page
    .getByRole('search', { name: 'Product search' })
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  await expect(page).toHaveURL(/\/shop\?search=wireless/);
  await expect(
    page.getByRole('heading', { name: mockProduct.name }),
  ).toBeVisible();
  const filters = page.locator('.catalogue-filter-panel > summary');
  if (await filters.isVisible()) await filters.click();
  await page.getByLabel('Minimum price', { exact: true }).fill('0.29');
  await page.getByLabel('Maximum price', { exact: true }).fill('30000.50');
  await page.getByLabel('Brand', { exact: true }).fill(mockProduct.brand);
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/minPrice=29/);
  await expect(page).toHaveURL(/maxPrice=3000050/);
  await page.getByLabel('Sort by').selectOption('price_asc');
  await expect(
    page.getByRole('heading', { name: mockProduct.name }),
  ).toBeVisible();
  await expect.poll(() => queries.at(-1)?.get('sort')).toBe('price_asc');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole('search').getByLabel('Search product names'),
  ).toHaveValue('wireless');
  await expect(page.getByLabel('Minimum price', { exact: true })).toHaveValue(
    '0.29',
  );
  await expect(page.getByLabel('Brand', { exact: true })).toHaveValue(
    mockProduct.brand,
  );
  await expect(page.getByLabel('Sort by')).toHaveValue('price_asc');
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(page).toHaveURL(/page=1/);
  await page.goBack();
  await expect(page).toHaveURL(/page=2/);
  await expect(
    page.getByRole('heading', { name: mockProduct.name }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('catalogue.png'),
    fullPage: true,
  });
});

test('real category IDs, empty state, error recovery and narrow layouts', async ({
  page,
}) => {
  let fail = true;
  let categoryId: string | null = null;
  await page.route(/\/api\/v1\/products(?:\?|$)/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    categoryId = q.get('categoryId');
    return fail
      ? route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE' } } })
      : route.fulfill({
          json: { data: { items: [], page: 1, limit: 12, hasMore: false } },
        });
  });
  await page.goto('/categories/electronics');
  await expect(
    page.getByRole('heading', { name: 'Products unavailable' }),
  ).toBeVisible();
  expect(categoryId).toBe(mockCategories[0]?.id);
  fail = false;
  await page.getByRole('button', { name: 'Retry products' }).click();
  await expect(
    page.getByRole('heading', { name: 'No products found' }),
  ).toBeVisible();
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.goto('/shop?page=bad');
  await expect(page.getByRole('alert')).toContainText(
    'filter values are invalid',
  );
  await page.getByRole('link', { name: 'Clear filters', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No products found' }),
  ).toBeVisible();
});

test('category discovery and unknown categories have honest states', async ({
  page,
}) => {
  await page.goto('/categories');
  await page
    .getByRole('region', { name: 'Browse categories' })
    .getByRole('link', { name: /Electronics/ })
    .click();
  await expect(page).toHaveURL('/categories/electronics');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Electronics' }),
  ).toBeVisible();
  await page.goto('/categories/unknown');
  await expect(
    page.getByRole('heading', { name: 'Category not found' }),
  ).toBeVisible();
});

test('many long category names scroll inside navigation without overflowing the page', async ({
  page,
}) => {
  const categories = Array.from({ length: 12 }, (_, index) => ({
    id: `cccccccc-cccc-4ccc-8ccc-${String(index + 1).padStart(12, '0')}`,
    name: `Category ${index + 1} ${'LongName'.repeat(6)}`,
    slug: `category-${index + 1}`,
    version: 1,
  }));
  await page.route('**/api/v1/categories', (route) =>
    route.fulfill({ json: { data: categories } }),
  );
  await page.goto('/shop');
  await expect(
    page.getByRole('heading', { name: 'Marketplace', exact: true }),
  ).toBeVisible();
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByRole('button', { name: 'Open store navigation' }).click();
  await expect(
    page.getByRole('navigation', { name: 'Mobile categories' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
