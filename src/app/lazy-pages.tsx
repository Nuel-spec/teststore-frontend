import { lazy } from 'react';
export const ReportsPage = lazy(() =>
  import('../features/reports').then((module) => ({
    default: module.ReportsPage,
  })),
);
export const CheckoutPage = lazy(() =>
  import('../features/checkout').then((module) => ({
    default: module.CheckoutPage,
  })),
);
export const CheckoutOrderPage = lazy(() =>
  import('../features/checkout').then((module) => ({
    default: module.CheckoutOrderPage,
  })),
);
export const OrdersPage = lazy(() =>
  import('../features/orders').then((module) => ({
    default: module.OrdersPage,
  })),
);
export const OrderPage = lazy(() =>
  import('../features/orders').then((module) => ({
    default: module.OrderPage,
  })),
);
export const AdminCategoriesPage = lazy(() =>
  import('../features/admin-categories').then((module) => ({
    default: module.AdminCategoriesPage,
  })),
);
export const SellerProductsPage = lazy(() =>
  import('../features/seller-catalogue').then((module) => ({
    default: module.SellerProductsPage,
  })),
);
export const SellerNewProductPage = lazy(() =>
  import('../features/seller-catalogue').then((module) => ({
    default: module.SellerNewProductPage,
  })),
);
export const SellerEditProductPage = lazy(() =>
  import('../features/seller-catalogue').then((module) => ({
    default: module.SellerEditProductPage,
  })),
);
export const SellerOrdersPage = lazy(() =>
  import('../features/seller-orders').then((module) => ({
    default: module.SellerOrdersPage,
  })),
);
export const SupportPage = lazy(() =>
  import('../features/support').then((module) => ({
    default: module.SupportPage,
  })),
);
export const AdminBannersPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminBannersPage,
  })),
);
export const AdminReviewsPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminReviewsPage,
  })),
);
export const AdminCampaignsPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminCampaignsPage,
  })),
);
export const AdminSuppressionPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminSuppressionPage,
  })),
);
export const AdminEmailPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminEmailPage,
  })),
);
export const AdminAuditPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminAuditPage,
  })),
);
export const AdminStaffPage = lazy(() =>
  import('../features/admin-content').then((module) => ({
    default: module.AdminStaffPage,
  })),
);
export const CataloguePage = lazy(() =>
  import('../features/catalogue').then((module) => ({
    default: module.CataloguePage,
  })),
);
export const CategoriesPage = lazy(() =>
  import('../features/catalogue').then((module) => ({
    default: module.CategoriesPage,
  })),
);
export const ProductPage = lazy(() =>
  import('../features/product').then((module) => ({
    default: module.ProductPage,
  })),
);
export const SellerApplicationPage = lazy(() =>
  import('../features/seller-profile').then((module) => ({
    default: module.SellerApplicationPage,
  })),
);
export const SellerSettingsPage = lazy(() =>
  import('../features/seller-profile').then((module) => ({
    default: module.SellerSettingsPage,
  })),
);
export const AdminOrdersPage = lazy(() =>
  import('../features/admin-operations').then((module) => ({
    default: module.AdminOrdersPage,
  })),
);
export const AdminReturnsPage = lazy(() =>
  import('../features/admin-operations').then((module) => ({
    default: module.AdminReturnsPage,
  })),
);
export const StaffSupportPage = lazy(() =>
  import('../features/staff-support').then((module) => ({
    default: module.StaffSupportPage,
  })),
);
export const AdminOverviewPage = lazy(() =>
  import('../features/admin-sellers').then((module) => ({
    default: module.AdminOverviewPage,
  })),
);
export const AdminSellersPage = lazy(() =>
  import('../features/admin-sellers').then((module) => ({
    default: module.AdminSellersPage,
  })),
);
export const AdminSellerDetailPage = lazy(() =>
  import('../features/admin-sellers').then((module) => ({
    default: module.AdminSellerDetailPage,
  })),
);
export const SellerOverviewPage = lazy(() =>
  import('../features/seller-finance').then((module) => ({
    default: module.SellerOverviewPage,
  })),
);
export const SellerEarningsPage = lazy(() =>
  import('../features/seller-finance').then((module) => ({
    default: module.SellerEarningsPage,
  })),
);
export const SellerPaymentsPage = lazy(() =>
  import('../features/seller-finance').then((module) => ({
    default: module.SellerPaymentsPage,
  })),
);
export const SellerPayoutAccountPage = lazy(() =>
  import('../features/seller-finance').then((module) => ({
    default: module.SellerPayoutAccountPage,
  })),
);
export const StaffFinancePage = lazy(() =>
  import('../features/admin-finance').then((module) => ({
    default: module.StaffFinancePage,
  })),
);
export const StaffPayoutPage = lazy(() =>
  import('../features/admin-finance').then((module) => ({
    default: module.StaffPayoutPage,
  })),
);
export const StaffBanksPage = lazy(() =>
  import('../features/admin-finance').then((module) => ({
    default: module.StaffBanksPage,
  })),
);
export const StaffCommissionPage = lazy(() =>
  import('../features/admin-finance').then((module) => ({
    default: module.StaffCommissionPage,
  })),
);
export const StaffCreatePayoutPage = lazy(() =>
  import('../features/admin-finance').then((module) => ({
    default: module.StaffCreatePayoutPage,
  })),
);
export const StaffEarningsPage = lazy(() =>
  import('../features/admin-finance').then((module) => ({
    default: module.StaffEarningsPage,
  })),
);
export const BasketPage = lazy(() =>
  import('../features/basket').then((module) => ({
    default: module.BasketPage,
  })),
);
