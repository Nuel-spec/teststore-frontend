import { Link } from 'react-router-dom';
import { Icon } from '../../shared/ui/icon';
import { Card } from '../../shared/ui/card';
import { storeNavigation } from './navigation';
import { PageTitle } from '../../shared/ui/page-title';

export function StorefrontHomePage() {
  return (
    <div className="store-container storefront-home">
      <PageTitle title="Great products, closer to home" />
      <section className="store-hero" aria-labelledby="store-hero-title">
        <div className="hero-copy">
          <p className="eyebrow">Everyday discoveries</p>
          <h1 id="store-hero-title">
            Great products, <br />
            closer to home.
          </h1>
          <p>
            Make room for your next favourite find. Explore a marketplace made
            for everyday life in Lagos.
          </p>
          <div className="hero-actions">
            <Link className="button button--primary" to="/shop">
              Explore the marketplace
              <Icon name="arrow" />
            </Link>
            <Link className="button button--secondary" to="/categories">
              Browse categories
            </Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-orbit hero-orbit--one" />
          <div className="hero-orbit hero-orbit--two" />
          <div className="hero-shopping-bag">
            <span className="bag-handle" />
            <span className="bag-letter">t.</span>
          </div>
          <span className="hero-art-caption">
            A little closer. A little better.
          </span>
        </div>
      </section>
      <section className="discovery-strip" aria-label="Explore TestStore">
        <Link to="/categories">
          <span className="tile-icon">
            <Icon name="grid" />
          </span>
          <div>
            <strong>Find your favourites</strong>
            <span>Explore by category</span>
          </div>
          <Icon name="chevron" />
        </Link>
        <Link to="/seller">
          <span className="tile-icon">
            <Icon name="bag" />
          </span>
          <div>
            <strong>Make room to grow</strong>
            <span>Your seller workspace</span>
          </div>
          <Icon name="chevron" />
        </Link>
        <Link to="/support">
          <span className="tile-icon">
            <Icon name="support" />
          </span>
          <div>
            <strong>Here to help</strong>
            <span>Find your way around</span>
          </div>
          <Icon name="chevron" />
        </Link>
      </section>
      <section
        className="home-categories"
        aria-labelledby="home-categories-title"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">Find your everyday</p>
            <h2 id="home-categories-title">A place for every kind of find.</h2>
          </div>
          <Link to="/categories">
            All categories
            <Icon name="arrow" />
          </Link>
        </div>
        <div className="category-tiles">
          {storeNavigation.slice(1).map((item, index) => (
            <Link className="category-tile" to={item.to} key={item.to}>
              <span className={`category-number category-number--${index}`}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3>{item.label}</h3>
              <span>
                Explore category
                <Icon name="arrow" />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <Card className="seller-callout">
        <div>
          <p className="eyebrow">For the next chapter</p>
          <h2>Your business. A little closer to everyone.</h2>
          <p>A dedicated space to organise your store, all in one place.</p>
        </div>
        <Link className="button button--secondary" to="/seller">
          Explore seller workspace
          <Icon name="arrow" />
        </Link>
      </Card>
    </div>
  );
}
