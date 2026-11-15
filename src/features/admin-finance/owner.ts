import { useSession } from '../auth';
export function useStaff() {
  const { user } = useSession();
  return user?.verified &&
    (user.role === 'administrator' || user.role === 'finance')
    ? {
        scope: user.id,
        role: user.role,
        base: user.role === 'administrator' ? '/admin/finance' : '/finance',
      }
    : undefined;
}
