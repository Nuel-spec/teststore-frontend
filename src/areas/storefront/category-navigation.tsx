import { CategoryLinks } from '../../features/catalogue';

export function CategoryNavigation({ mobile = false }: { mobile?: boolean }) {
  return <CategoryLinks mobile={mobile} />;
}
