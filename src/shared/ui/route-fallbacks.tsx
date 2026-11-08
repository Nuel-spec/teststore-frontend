import { Link } from 'react-router-dom';
import { PageTitle } from './page-title';

export function NotFound() {
  return (
    <main className="page">
      <PageTitle title="Page not found" />
      <h1>Page not found</h1>
      <Link to="/">Return to storefront</Link>
    </main>
  );
}

export function RouteError() {
  return (
    <main className="page" role="alert">
      <PageTitle title="Something went wrong" />
      <h1>Something went wrong</h1>
      <a href="/">Return to storefront</a>
    </main>
  );
}
