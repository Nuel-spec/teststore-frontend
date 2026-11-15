import { createBrowserRouter, Navigate } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { StorefrontLayout } from '../areas/storefront/layout';
import { CheckoutLayout } from '../areas/storefront/checkout-layout';
import { SellerLayout } from '../areas/seller/layout';
import { AdminLayout } from '../areas/admin/layout';
import { StorefrontHomePage } from '../areas/storefront/home-page';
import { CataloguePage, CategoriesPage } from '../features/catalogue';
import { sellerNavigation } from '../areas/seller/navigation';
import { adminNavigation } from '../areas/admin/navigation';
import {
  AdminOverviewPage,
  AdminSellersPage,
  AdminSellerDetailPage,
} from '../features/admin-sellers';
import {
  AdminOrdersPage,
  AdminReturnsPage,
} from '../features/admin-operations';
import { SectionPage } from '../shared/ui/section-page';
import { NotFound, RouteError } from '../shared/ui/route-fallbacks';
import { AuthPage, RequireRole } from '../features/auth';
import { SessionBoundary } from './session-boundary';
import { RequireSellerApproval } from '../features/seller-access';
import { ProductPage } from '../features/product';
import { BasketPage } from '../features/basket';
import { CheckoutPage, CheckoutOrderPage } from '../features/checkout';
import { OrdersPage, OrderPage } from '../features/orders';
import { SupportPage } from '../features/support';
import { SellerOrdersPage } from '../features/seller-orders';
import {
  SellerOverviewPage,
  SellerEarningsPage,
  SellerPaymentsPage,
  SellerPayoutAccountPage,
} from '../features/seller-finance';
import {
  SellerProductsPage,
  SellerNewProductPage,
  SellerEditProductPage,
} from '../features/seller-catalogue';
import { SellerApplicationLayout } from '../areas/seller/application-layout';
import {
  SellerApplicationPage,
  SellerSettingsPage,
} from '../features/seller-profile';

export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    element: <SessionBoundary />,
    children: [
      ...(
        [
          'login',
          'signup',
          'forgot-password',
          'reset-password',
          'verify-email',
          'request-verification',
        ] as const
      ).map((mode) => ({
        path: `/${mode}`,
        element: <AuthPage key={mode} mode={mode} />,
      })),
      {
        path: '/',
        element: <StorefrontLayout />,
        children: [
          {
            index: true,
            element: <StorefrontHomePage />,
          },
          { path: 'shop', element: <CataloguePage /> },
          { path: 'products/:id', element: <ProductPage /> },
          { path: 'basket', element: <BasketPage /> },
          { path: 'orders', element: <OrdersPage /> },
          { path: 'orders/:id', element: <OrderPage /> },
          { path: 'support', element: <SupportPage /> },
          { path: 'support/:id', element: <SupportPage /> },
          { path: 'categories', element: <CategoriesPage /> },
          { path: 'categories/:slug', element: <CataloguePage /> },
        ],
      },
      {
        path: '/checkout',
        element: <CheckoutLayout />,
        children: [
          { index: true, element: <CheckoutPage /> },
          { path: 'orders/:id', element: <CheckoutOrderPage /> },
        ],
      },
      {
        element: <RequireRole role={['customer', 'seller']} />,
        children: [
          {
            path: '/seller/apply',
            element: <SellerApplicationLayout />,
            children: [{ index: true, element: <SellerApplicationPage /> }],
          },
          {
            path: '/seller/settings',
            element: <SellerLayout />,
            children: [
              { index: true, element: <Navigate replace to="profile" /> },
              ...(['profile', 'verification', 'security'] as const).map(
                (section) => ({
                  path: section,
                  element: <SellerSettingsPage section={section} />,
                }),
              ),
            ],
          },
          {
            element: <RequireSellerApproval />,
            children: [
              {
                path: '/seller',
                element: <SellerLayout />,
                children: [
                  {
                    index: true,
                    element: <SellerOverviewPage />,
                  },
                  { path: 'products', element: <SellerProductsPage /> },
                  { path: 'orders', element: <SellerOrdersPage /> },
                  { path: 'orders/:suborderId', element: <SellerOrdersPage /> },
                  { path: 'earnings', element: <SellerEarningsPage /> },
                  { path: 'payouts', element: <SellerPaymentsPage /> },
                  {
                    path: 'payouts/:payoutId',
                    element: <SellerPaymentsPage />,
                  },
                  {
                    path: 'settings/payment',
                    element: <SellerPayoutAccountPage />,
                  },
                  { path: 'products/new', element: <SellerNewProductPage /> },
                  {
                    path: 'products/:productId/edit',
                    element: <SellerEditProductPage />,
                  },
                  {
                    path: 'inventory',
                    element: <SellerProductsPage inventory />,
                  },
                  ...sellerNavigation
                    .slice(1)
                    .filter(
                      (item) =>
                        ![
                          '/seller/settings',
                          '/seller/products',
                          '/seller/inventory',
                          '/seller/orders',
                          '/seller/earnings',
                          '/seller/payouts',
                        ].includes(item.to),
                    )
                    .map((item) => ({
                      path: item.to.slice('/seller/'.length),
                      element: (
                        <SectionPage
                          title={item.label}
                          area="Seller dashboard"
                          homeTo="/seller"
                          icon={item.icon}
                        />
                      ),
                    })),
                ],
              },
            ],
          },
        ],
      },
      {
        element: <RequireRole role="administrator" />,
        children: [
          {
            path: '/admin',
            element: <AdminLayout />,
            children: [
              {
                index: true,
                element: <AdminOverviewPage />,
              },
              { path: 'sellers', element: <AdminSellersPage /> },
              { path: 'orders', element: <AdminOrdersPage /> },
              { path: 'orders/:orderId', element: <AdminOrdersPage /> },
              {
                path: 'delivery',
                element: <AdminOrdersPage view="delivery" />,
              },
              {
                path: 'delivery/:orderId',
                element: <AdminOrdersPage view="delivery" />,
              },
              {
                path: 'ready-for-pickup',
                element: <AdminOrdersPage view="ready-for-pickup" />,
              },
              {
                path: 'ready-for-pickup/:orderId',
                element: <AdminOrdersPage view="ready-for-pickup" />,
              },
              {
                path: 'cancelled',
                element: <AdminOrdersPage view="cancelled" />,
              },
              {
                path: 'cancelled/:orderId',
                element: <AdminOrdersPage view="cancelled" />,
              },
              { path: 'returns', element: <AdminReturnsPage /> },
              {
                path: 'returns/:requestId',
                element: <AdminOrdersPage returnDetail />,
              },
              { path: 'sellers/:sellerId', element: <AdminSellerDetailPage /> },
              {
                path: 'verification',
                element: <AdminSellersPage reviewQueue />,
              },
              {
                path: 'verification/:sellerId',
                element: <AdminSellerDetailPage reviewQueue />,
              },
              ...adminNavigation
                .slice(1)
                .filter(
                  (item) =>
                    ![
                      '/admin/sellers',
                      '/admin/verification',
                      '/admin/orders',
                      '/admin/delivery',
                      '/admin/returns',
                    ].includes(item.to),
                )
                .map((item) => ({
                  path: item.to.slice('/admin/'.length),
                  element: (
                    <SectionPage
                      title={item.label}
                      area="Admin dashboard"
                      homeTo="/admin"
                      icon={item.icon}
                    />
                  ),
                })),
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const createAppRouter = () => createBrowserRouter(routes);
