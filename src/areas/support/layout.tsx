import { WorkspaceLayout } from '../../shared/ui/workspace-layout';
import { AccountControl } from '../../features/auth';
export function SupportLayout() {
  return (
    <WorkspaceLayout
      area="Support"
      items={[
        { label: 'Support inbox', to: '/staff/support', icon: 'support' },
      ]}
      account={<AccountControl />}
    />
  );
}
