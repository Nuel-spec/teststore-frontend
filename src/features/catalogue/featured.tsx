import { Link } from 'react-router-dom';
import { Button } from '../../shared/ui/button';
import { catalogueApi } from './api';
import { ProductGrid } from './product-grid';
import './catalogue.css';

export function LatestProducts() {
  const query = catalogueApi.useProductsQuery({
    sort: 'newest',
    page: 1,
    limit: 8,
  });
  return (
    <section
      className="latest-products"
      aria-labelledby="latest-products-title"
    >
      <div className="section-heading">
        <h2 id="latest-products-title">Latest finds</h2>
        <Link to="/shop">Browse products</Link>
      </div>
      {query.isLoading && <p role="status">Loading products…</p>}
      {query.isError ? (
        <div role="alert">
          <p>We could not load the latest products.</p>
          <Button onClick={() => void query.refetch()}>
            Retry latest products
          </Button>
        </div>
      ) : (
        query.data &&
        (query.data.items.length ? (
          <ProductGrid products={query.data.items} />
        ) : (
          <p>New finds are on their way. Check back soon.</p>
        ))
      )}
    </section>
  );
}
