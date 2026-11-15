import { useSession } from '../auth';
export function useOperationsScope() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? user.id : undefined;
}
