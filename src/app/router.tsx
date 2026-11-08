import { createBrowserRouter } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { StorefrontLayout } from '../areas/storefront/layout';
import { SellerLayout } from '../areas/seller/layout';
import { AdminLayout } from '../areas/admin/layout';
import { FoundationPage } from '../shared/ui/foundation-page';
import { NotFound, RouteError } from '../shared/ui/route-fallbacks';

export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      {
        path: '/',
        element: <StorefrontLayout />,
        children: [
          {
            index: true,
            element: <FoundationPage area="Customer storefront" />,
          },
        ],
      },
      {
        path: '/seller',
        element: <SellerLayout />,
        children: [
          { index: true, element: <FoundationPage area="Seller dashboard" /> },
        ],
      },
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <FoundationPage area="Admin dashboard" /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const createAppRouter = () => createBrowserRouter(routes);
