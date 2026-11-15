import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { routes } from './router';
import { createAppStore } from './store';
import { mockTokens } from '../test/auth-fixtures';

function renderRoute(path: string) {
  const store = createAppStore();
  store.credentials.install(
    mockTokens(path.startsWith('/admin') ? 'administrator' : 'seller'),
  );
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return router;
}

it.each([
  ['/', 'Great products, closer to home.'],
  ['/seller', 'Seller dashboard'],
  ['/admin', 'Admin dashboard'],
])('loads %s directly', async (path, title) => {
  renderRoute(path);
  expect(
    await screen.findByRole('heading', { level: 1, name: title }),
  ).toBeInTheDocument();
});

it('opens the seller workspace from the storefront footer', async () => {
  renderRoute('/');
  await userEvent.click(
    within(screen.getByRole('navigation', { name: 'For sellers' })).getByRole(
      'link',
      { name: 'Seller dashboard' },
    ),
  );
  expect(
    await screen.findByRole('heading', { name: 'Seller dashboard' }),
  ).toBeInTheDocument();
});

it.each([
  ['/seller/products', 'Products', 'Seller navigation'],
  ['/admin/orders', 'Orders', 'Admin navigation'],
])(
  'shows the active section and breadcrumb at %s',
  async (path, title, navLabel) => {
    renderRoute(path);
    expect(
      await screen.findByRole('heading', { level: 1, name: title }),
    ).toBeInTheDocument();
    const navigation = within(
      screen.getByRole('navigation', { name: navLabel }),
    );
    expect(navigation.getByRole('link', { name: title })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      navigation.getByRole('link', { name: 'Overview' }),
    ).not.toHaveAttribute('aria-current');
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText(
        title,
      ),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name:
          path === '/seller/products'
            ? 'Your products'
            : `Coming soon: ${title}`,
      }),
    ).toBeInTheDocument();
    expect(document.title).toBe(`${title} | TestStore`);
  },
);

it('marks the selected category active on category routes', async () => {
  renderRoute('/categories/electronics');
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Electronics' }),
  ).toBeInTheDocument();
  const categories = within(
    screen.getByRole('navigation', { name: 'Categories' }),
  );
  expect(categories.getByRole('link', { name: 'Electronics' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(
    categories.getByRole('link', { name: 'All categories' }),
  ).not.toHaveAttribute('aria-current');
});

it('recovers from a section placeholder to its own workspace', async () => {
  renderRoute('/admin/finance');
  await userEvent.click(
    await screen.findByRole('link', { name: 'Back to admin dashboard' }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Admin dashboard' }),
  ).toBeInTheDocument();
});

it('provides a recovery link for unknown routes', async () => {
  renderRoute('/missing');
  expect(
    await screen.findByRole('heading', { name: 'Page not found' }),
  ).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('link', { name: 'Return to storefront' }),
  );
  expect(
    await screen.findByRole('heading', {
      name: 'Great products, closer to home.',
    }),
  ).toBeInTheDocument();
});
