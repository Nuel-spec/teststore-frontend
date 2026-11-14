import { WorkspaceLayout } from '../../shared/ui/workspace-layout';
import { adminNavigation } from './navigation';
import { AccountControl } from '../../features/auth';

export function AdminLayout() {
  return (
    <WorkspaceLayout
      area="Admin"
      items={adminNavigation}
      account={<AccountControl />}
    />
  );
}
