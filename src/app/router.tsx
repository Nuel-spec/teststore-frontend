import { createBrowserRouter } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { StorefrontLayout } from '../areas/storefront/layout';
import { SellerLayout } from '../areas/seller/layout';
import { AdminLayout } from '../areas/admin/layout';
import { StorefrontHomePage } from '../areas/storefront/home-page';
import { storeNavigation } from '../areas/storefront/navigation';
import { sellerNavigation } from '../areas/seller/navigation';
import { adminNavigation } from '../areas/admin/navigation';
import { WorkspaceOverview } from '../shared/ui/workspace-overview';
import { SectionPage } from '../shared/ui/section-page';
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
            element: <StorefrontHomePage />,
          },
          ...[
            { label: 'Browse products', to: '/shop' },
            ...storeNavigation,
            { label: 'Help & support', to: '/support' },
          ].map((item) => ({
            path: item.to.slice(1),
            element: (
              <SectionPage title={item.label} area="Storefront" homeTo="/" />
            ),
          })),
        ],
      },
      {
        path: '/seller',
        element: <SellerLayout />,
        children: [
          {
            index: true,
            element: (
              <WorkspaceOverview area="Seller" items={sellerNavigation} />
            ),
          },
          ...sellerNavigation.slice(1).map((item) => ({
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
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: <WorkspaceOverview area="Admin" items={adminNavigation} />,
          },
          ...adminNavigation.slice(1).map((item) => ({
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
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const createAppRouter = () => createBrowserRouter(routes);
