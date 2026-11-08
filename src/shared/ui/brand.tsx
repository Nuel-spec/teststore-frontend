import { Link } from 'react-router-dom';

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="TestStore home">
      <span className="brand-mark" aria-hidden="true">
        T
      </span>
      <span>
        test<span className="brand-accent">store</span>
      </span>
    </Link>
  );
}
