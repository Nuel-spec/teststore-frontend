import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { catalogueApi } from './api';
import { readQuery } from './contracts';
import { CategoryDiscovery } from './discovery';
import { CatalogueFilters } from './filters';
import { CatalogueFilterPanel } from './filter-panel';
import { moneyToMinor } from './money';
import { ProductGrid } from './product-grid';
import type { CatalogueQuery, Category } from './contracts';
import './catalogue.css';

export function CategoriesPage() {
  return (
    <div className="store-container catalogue-page">
      <PageHeader
        title="All categories"
        description="Find your next discovery."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'All categories' }]}
      />
      <CategoryDiscovery heading={false} />
      <Link to="/shop">Browse all products</Link>
    </div>
  );
}

export function CataloguePage() {
  const { slug } = useParams();
  const [search] = useSearchParams();
  const categories = catalogueApi.useCategoriesQuery();
  const parsed = readQuery(search);
  const category = slug
    ? categories.data?.find((item) => item.slug === slug)
    : undefined;
  const title = slug ? (category?.name ?? 'Category') : 'Marketplace';
  if (slug && categories.isLoading)
    return (
      <div className="store-container catalogue-page">
        <PageHeader title="Category" />
        <p role="status">Loading category…</p>
      </div>
    );
  if (slug && categories.isError)
    return (
      <div className="store-container catalogue-page">
        <PageHeader title="Category unavailable" />
        <p role="alert">We could not load this category.</p>
        <Button onClick={() => void categories.refetch()}>
          Retry category
        </Button>
      </div>
    );
  if (slug && !category)
    return (
      <div className="store-container catalogue-page">
        <PageHeader title="Category not found" />
        <p>This category is unavailable.</p>
        <Link to="/categories">Browse categories</Link>
      </div>
    );
  if (!parsed.success)
    return (
      <div className="store-container catalogue-page">
        <PageHeader title={title} />
        <p role="alert">
          These search or filter values are invalid. Check prices, page numbers
          and filter lengths.
        </p>
        <Link to={slug ? `/categories/${slug}` : '/shop'}>Clear filters</Link>
      </div>
    );
  const query = {
    ...parsed.data,
    ...(category ? { categoryId: category.id } : {}),
  };
  return (
    <CatalogueResults
      query={query}
      categories={categories.data ?? []}
      title={title}
      categoriesFailed={categories.isError}
      retryCategories={() => void categories.refetch()}
    />
  );
}

function CatalogueResults({
  query,
  categories,
  title,
  categoriesFailed,
  retryCategories,
}: {
  query: CatalogueQuery;
  categories: readonly Category[];
  title: string;
  categoriesFailed: boolean;
  retryCategories: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const products = catalogueApi.useProductsQuery(query);
  const data = products.currentData;
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  return (
    <div className="store-container catalogue-page">
      <PageHeader
        title={title}
        description="Discover products from the marketplace."
        breadcrumbs={[
          { label: 'Home', to: '/' },
          { label: 'All categories', to: '/categories' },
          { label: title },
        ]}
      />
      {categoriesFailed && (
        <div role="alert">
          <p>
            Category choices could not be loaded. You can still browse products.
          </p>
          <Button onClick={retryCategories}>Retry categories</Button>
        </div>
      )}
      <div className="catalogue-layout">
        <aside aria-label="Product filters">
          <CatalogueFilterPanel>
            <CatalogueFilters
              key={JSON.stringify(query)}
              query={query}
              categories={categories}
              apply={(values) => {
                const next = new URLSearchParams();
                for (const key of [
                  'search',
                  'brand',
                  'colour',
                  'size',
                ] as const)
                  if (values[key]) next.set(key, values[key]);
                for (const key of ['minPrice', 'maxPrice'] as const) {
                  const minor = moneyToMinor(values[key]);
                  if (minor !== undefined) next.set(key, String(minor));
                }
                next.set('sort', query.sort);
                next.set('limit', String(query.limit));
                const selected = categories.find(
                  (item) => item.id === values.categoryId,
                );
                if (values.categoryId && !selected)
                  next.set('categoryId', values.categoryId);
                navigate(
                  `${selected ? `/categories/${selected.slug}` : '/shop'}?${next}`,
                );
              }}
            />
            <Link className="catalogue-clear" to="/shop">
              Clear all filters
            </Link>
          </CatalogueFilterPanel>
        </aside>
        <section
          className="catalogue-results"
          aria-label="Product results"
          aria-busy={products.isFetching}
        >
          <div className="catalogue-toolbar">
            <p aria-live="polite">
              {data
                ? `Page ${data.page} · ${data.items.length} ${data.items.length === 1 ? 'product' : 'products'} on this page`
                : 'Products'}
            </p>
            <div>
              <label htmlFor="catalogue-sort">Sort by</label>
              <select
                id="catalogue-sort"
                value={query.sort}
                onChange={(event) => change('sort', event.target.value)}
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="popularity">Popularity</option>
              </select>
            </div>
          </div>
          {products.isFetching && <p role="status">Loading products…</p>}
          {products.isError ? (
            <div role="alert" className="catalogue-state">
              <h2>Products unavailable</h2>
              <p>We could not load products. Please try again.</p>
              <Button onClick={() => void products.refetch()}>
                Retry products
              </Button>
            </div>
          ) : (
            data &&
            (data.items.length ? (
              <ProductGrid products={data.items} />
            ) : (
              <div className="catalogue-state">
                <h2>No products found</h2>
                <p>Try another name or adjust your filters.</p>
                <Link to="/shop">Clear filters</Link>
              </div>
            ))
          )}
          <nav className="catalogue-pagination" aria-label="Product pages">
            <Button
              variant="secondary"
              disabled={query.page <= 1 || products.isFetching}
              onClick={() => change('page', String(query.page - 1))}
            >
              Previous page
            </Button>
            <span>Page {query.page}</span>
            <Button
              variant="secondary"
              disabled={
                !data?.hasMore ||
                products.isFetching ||
                query.page >= 10000 ||
                products.isError
              }
              onClick={() => change('page', String(query.page + 1))}
            >
              Next page
            </Button>
          </nav>
        </section>
      </div>
    </div>
  );
}
