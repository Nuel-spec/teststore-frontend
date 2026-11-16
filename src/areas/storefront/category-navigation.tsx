import { CategoryLinks } from '../../features/catalogue/storefront';

export function CategoryNavigation({ mobile = false }: { mobile?: boolean }) {
  return <CategoryLinks mobile={mobile} />;
}
