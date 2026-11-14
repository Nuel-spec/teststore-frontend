import { useSession } from '../auth';

export function useBasketScope() {
  const { user, pending, accountUnavailable } = useSession();
  if (pending) return 'checking';
  if (accountUnavailable) return 'session-unavailable';
  return user ? (user.role === 'customer' ? user.id : 'forbidden') : 'guest';
}
