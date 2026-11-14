import { Link, NavLink } from 'react-router-dom';
import { catalogueApi } from './api';
import { Icon } from '../../shared/ui/icon';
import { Button } from '../../shared/ui/button';

export function CategoryLinks({ mobile = false }: { mobile?: boolean }) {
  const query = catalogueApi.useCategoriesQuery();
  return (
    <nav
      className={
        mobile
          ? 'category-navigation category-navigation--mobile'
          : 'category-navigation'
      }
      aria-label={mobile ? 'Mobile categories' : 'Categories'}
    >
      <NavLink to="/categories" end>
        <Icon name="grid" />
        All categories
      </NavLink>
      {query.data?.map((category) => (
        <NavLink key={category.id} to={`/categories/${category.slug}`} end>
          {category.name}
        </NavLink>
      ))}
    </nav>
  );
}

export function CategoryDiscovery({ heading = true }: { heading?: boolean }) {
  const query = catalogueApi.useCategoriesQuery();
  return (
    <section className="home-categories" aria-label="Browse categories">
      {heading && (
        <div className="section-heading">
          <div>
            <p className="eyebrow">Find your everyday</p>
            <h2>A place for every kind of find.</h2>
          </div>
          <Link to="/categories">All categories</Link>
        </div>
      )}
      {query.isLoading && <p role="status">Loading categories…</p>}
      {query.isError ? (
        <div role="alert">
          <p>We could not load categories.</p>
          <Button onClick={() => void query.refetch()}>Retry categories</Button>
        </div>
      ) : (
        query.data &&
        (query.data.length ? (
          <div className="category-tiles">
            {query.data.map((category, index) => (
              <Link
                key={category.id}
                to={`/categories/${category.slug}`}
                className="category-tile"
              >
                <span
                  className={`category-number category-number--${index % 5}`}
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{category.name}</h3>
                <span>
                  Explore category
                  <Icon name="arrow" />
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p>No categories are available yet.</p>
        ))
      )}
    </section>
  );
}
