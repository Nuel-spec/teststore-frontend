import { Link, Outlet } from 'react-router-dom';
import { Brand } from '../../shared/ui/brand';
import { Icon } from '../../shared/ui/icon';
import './checkout-layout.css';

export function CheckoutLayout() {
  return (
    <div className="checkout-layout-shell">
      <a className="skip-link" href="#main-content" tabIndex={0}>
        Skip to content
      </a>
      <header className="checkout-shell-header">
        <div>
          <Brand />
          <nav aria-label="Checkout navigation">
            <Link to="/basket">Back to basket</Link>
            <span>
              <Icon name="bag" /> Online checkout
            </span>
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
