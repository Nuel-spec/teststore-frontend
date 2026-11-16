import { Link, Outlet } from 'react-router-dom';
import { Brand } from '../../shared/ui/brand';
import { Icon } from '../../shared/ui/icon';
import { NavigationDrawer } from '../../shared/ui/navigation-drawer';
import { CategoryNavigation } from './category-navigation';
import './storefront.css';
import { AccountControl } from '../../features/auth';
import { CatalogueSearch } from '../../features/catalogue/storefront';
import { BasketLink } from '../../features/basket/storefront';

export function StorefrontLayout() {
  return (
    <div className="storefront">
      <a className="skip-link" href="#main-content" tabIndex={0}>
        Skip to content
      </a>
      <div className="announcement">
        <div className="store-container">
          <span>Discover sellers closer to home</span>
          <div>
            <Link to="/seller/apply">Sell on TestStore</Link>
            <Link to="/support">Help & support</Link>
          </div>
        </div>
      </div>
      <header className="storefront-header">
        <div className="store-container storefront-header-content">
          <NavigationDrawer label="store navigation">
            <Brand />
            <CategoryNavigation mobile />
            <div className="drawer-extra-links">
              <Link to="/shop">Browse products</Link>
              <Link to="/orders">Track an order</Link>
              <Link to="/support">Help & support</Link>
              <Link to="/seller/apply">Sell on TestStore</Link>
            </div>
          </NavigationDrawer>
          <Brand />
          <CatalogueSearch />
          <AccountControl />
          <BasketLink />
          <div className="delivery-location">
            <Icon name="pin" />
            <div>
              <span>Closer to home</span>
              <strong>Lagos, Nigeria</strong>
            </div>
          </div>
          <Link className="header-support" to="/support">
            <Icon name="support" />
            <span>Support</span>
          </Link>
        </div>
      </header>
      <div className="storefront-category-bar">
        <div className="store-container">
          <CategoryNavigation />
          <Link className="new-arrivals-link" to="/shop">
            Discover more
            <Icon name="arrow" />
          </Link>
        </div>
      </div>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="storefront-footer">
        <div className="store-container">
          <div className="footer-grid">
            <div className="footer-intro">
              <Brand />
              <p>
                A place for everyday discoveries.
                <br />
                Closer to home.
              </p>
            </div>
            <nav aria-label="Shop">
              <h2>Shop</h2>
              <Link to="/shop">Browse products</Link>
              <Link to="/categories">Categories</Link>
            </nav>
            <nav aria-label="For sellers">
              <h2>For sellers</h2>
              <Link to="/seller">Seller dashboard</Link>
              <Link to="/seller/products">Your products</Link>
            </nav>
            <nav aria-label="Help">
              <h2>Here to help</h2>
              <Link to="/support">Help & support</Link>
              <Link to="/">Back to storefront</Link>
              <Link to="/orders">Track an order</Link>
            </nav>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} TestStore</span>
            <span>Lagos, Nigeria</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
