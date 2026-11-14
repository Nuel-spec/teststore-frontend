import { WorkspaceLayout } from '../../shared/ui/workspace-layout';
import { sellerNavigation } from './navigation';
import { AccountControl } from '../../features/auth';

export function SellerLayout() {
  return (
    <WorkspaceLayout
      area="Seller"
      items={sellerNavigation}
      account={<AccountControl />}
    />
  );
}
