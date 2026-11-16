import { Link } from 'react-router-dom';

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="TestStore home">
      <span className="brand-mark" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          aria-hidden="true"
          focusable="false"
        >
          <path fill="currentColor" d="M5 4h14v3h-5.5v14h-3V7H5z" />
        </svg>
      </span>
      <span>
        test<span className="brand-accent">store</span>
      </span>
    </Link>
  );
}
