import { WorkspaceLayout } from '../../shared/ui/workspace-layout';
import { adminNavigation } from './navigation';

export function AdminLayout() {
  return <WorkspaceLayout area="Admin" items={adminNavigation} />;
}
