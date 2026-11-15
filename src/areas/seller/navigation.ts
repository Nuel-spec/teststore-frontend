import type { NavigationItem } from '../../shared/ui/workspace-navigation';

export const sellerNavigation = [
  { label: 'Overview', to: '/seller', icon: 'grid' },
  { label: 'Products', to: '/seller/products', icon: 'box' },
  { label: 'Inventory', to: '/seller/inventory', icon: 'box' },
  { label: 'Orders', to: '/seller/orders', icon: 'orders' },
  { label: 'Earnings', to: '/seller/earnings', icon: 'wallet' },
  { label: 'Payments', to: '/seller/payouts', icon: 'wallet' },
  { label: 'Settings', to: '/seller/settings', icon: 'settings' },
] as const satisfies readonly NavigationItem[];
