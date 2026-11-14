import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from './session';
import { Button } from '../../shared/ui/button';
import './auth.css';

export function AccountControl() {
  const session = useSession();
  const [error, setError] = useState('');
  if (!session.user)
    return (
      <div className="account-control">
        <Link to="/login">Sign in</Link>
        {error && <p role="alert">{error}</p>}
      </div>
    );
  return (
    <div className="account-control">
      <span>{session.user.name}</span>
      <Button
        variant="secondary"
        disabled={session.pending}
        onClick={async () => {
          setError('');
          try {
            await session.logout();
          } catch {
            setError(
              'Signed out on this device. Server sign-out could not be confirmed.',
            );
          }
        }}
      >
        Sign out
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
