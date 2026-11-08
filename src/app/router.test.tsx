import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { routes } from './router';
import { createAppStore } from './store';

function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={createAppStore()}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return router;
}

it.each([
  ['/', 'Customer storefront'],
  ['/seller', 'Seller dashboard'],
  ['/admin', 'Admin dashboard'],
])('loads %s directly', async (path, title) => {
  renderRoute(path);
  expect(
    await screen.findByRole('heading', { level: 1, name: title }),
  ).toBeInTheDocument();
});

it('navigates between application areas', async () => {
  renderRoute('/');
  await userEvent.click(screen.getByRole('link', { name: 'Seller dashboard' }));
  expect(
    await screen.findByRole('heading', { name: 'Seller dashboard' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'Seller dashboard' }),
  ).toHaveAttribute('aria-current', 'page');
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
    await screen.findByRole('heading', { name: 'Customer storefront' }),
  ).toBeInTheDocument();
});
