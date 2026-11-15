import { WorkspaceLayout } from '../../shared/ui/workspace-layout';
import { AccountControl } from '../../features/auth';
export function FinanceLayout() {
  return (
    <WorkspaceLayout
      area="Finance"
      items={[
        { label: 'Finance', to: '/finance', icon: 'wallet' },
        { label: 'Reports', to: '/finance/reports', icon: 'chart' },
      ]}
      account={<AccountControl />}
    />
  );
}
