import type { NavigationItem } from '../../shared/ui/workspace-navigation';

export const adminNavigation = [
  { label: 'Overview', to: '/admin', icon: 'grid' },
  { label: 'Orders', to: '/admin/orders', icon: 'orders' },
  { label: 'Catalogue', to: '/admin/catalogue', icon: 'box' },
  { label: 'Sellers', to: '/admin/sellers', icon: 'people' },
  { label: 'Application review', to: '/admin/verification', icon: 'people' },
  { label: 'Delivery', to: '/admin/delivery', icon: 'truck' },
  { label: 'Returns', to: '/admin/returns', icon: 'return' },
  { label: 'Finance', to: '/admin/finance', icon: 'wallet' },
  { label: 'Reports', to: '/admin/reports', icon: 'chart' },
  { label: 'Content', to: '/admin/content', icon: 'grid' },
  { label: 'Support', to: '/admin/support', icon: 'support' },
  { label: 'Staff & roles', to: '/admin/staff', icon: 'people' },
  { label: 'Audit log', to: '/admin/audit-log', icon: 'orders' },
] as const satisfies readonly NavigationItem[];
