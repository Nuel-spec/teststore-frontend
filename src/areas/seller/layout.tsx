import { WorkspaceLayout } from '../../shared/ui/workspace-layout';
import { sellerNavigation } from './navigation';

export function SellerLayout() {
  return <WorkspaceLayout area="Seller" items={sellerNavigation} />;
}
