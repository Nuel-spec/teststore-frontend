import { createContext, useContext } from 'react';
import type { LoginInput, User } from './contracts';

export type Session = {
  notice: string;
  user: User | undefined;
  pending: boolean;
  accountUnavailable: boolean;
  retryAccount: () => void;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
};
export const SessionContext = createContext<Session | undefined>(undefined);
export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('Session provider is missing.');
  return session;
}
