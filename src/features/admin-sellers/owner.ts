import { useSession } from '../auth';
export function useAdminScope() {
  const { user } = useSession();
  return user?.role === 'administrator' && user.verified ? user.id : undefined;
}
