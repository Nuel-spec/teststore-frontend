import { useEffect, useRef, useState } from 'react';
import { env } from '../../shared/config/env';
import { Icon } from '../../shared/ui/icon';
import { catalogueApi } from './api';
import { displayPrice } from './contracts';
import type { Product } from './contracts';
import { Link } from 'react-router-dom';

function ProductMedia({ product }: { product: Product }) {
  const element = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === 'undefined',
  );
  useEffect(() => {
    if (visible || !element.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [visible]);
  const query = catalogueApi.useProductMediaQuery(product.id, {
    skip: !visible,
  });
  const [failed, setFailed] = useState(false);
  const image = query.data?.[0];
  return (
    <div className="product-media" ref={element}>
      {image && !failed ? (
        <img
          loading="lazy"
          src={`${env.VITE_API_BASE_URL.replace(/\/$/, '')}/api/v1/products/${product.id}/images/${image.id}`}
          alt={image.alt || product.name}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="product-image-placeholder">
          <Icon name="bag" />
          <span>
            {!visible || query.isLoading
              ? 'Loading image…'
              : 'Image unavailable'}
          </span>
        </div>
      )}
    </div>
  );
}
export function ProductGrid({ products }: { products: readonly Product[] }) {
  return (
    <div className="product-grid">
      {products.map((product) => (
        <article key={product.id} className="product-card">
          <Link
            to={`/products/${product.id}`}
            aria-label={`View ${product.name}`}
          >
            <ProductMedia product={product} />
          </Link>
          <div className="product-card-copy">
            <p className="eyebrow">
              {product.ownerType === 'company'
                ? 'TestStore'
                : 'Independent seller'}
            </p>
            <h3>
              <Link to={`/products/${product.id}`}>{product.name}</Link>
            </h3>
            <p>
              {product.brand} · {product.colour} · {product.sizeMetadata}
            </p>
            <strong>{displayPrice(product.priceMinor)}</strong>
            <p className="product-stock">
              {product.stock > 0 ? 'Available' : 'Out of stock'}
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}
