import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { Icon } from '../../shared/ui/icon';
import { env } from '../../shared/config/env';
import { AddToBasket } from '../basket';
import { displayPrice } from '../catalogue/contracts';
import { productApi } from './api';
import type { ProductDetail } from './api';
import './product.css';

function Gallery({ product }: { product: ProductDetail }) {
  const [selected, setSelected] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const image =
    product.images.find((item) => item.id === selected) ?? product.images[0];
  const imageUrl = (id: string) =>
    `${env.VITE_API_BASE_URL.replace(/\/$/, '')}/api/v1/products/${product.id}/images/${id}`;
  return (
    <section className="product-gallery" aria-label="Product images">
      <div className="product-gallery-main">
        {image && image.id !== failed ? (
          <img
            src={imageUrl(image.id)}
            alt={image.alt || product.name}
            onError={() => setFailed(image.id)}
          />
        ) : (
          <div className="product-gallery-fallback">
            <Icon name="bag" />
            <p>Product image unavailable</p>
          </div>
        )}
      </div>
      {product.images.length > 1 && (
        <div className="product-thumbnails">
          {product.images.map((item, index) => (
            <button
              type="button"
              key={item.id}
              aria-label={`View image ${index + 1}`}
              aria-pressed={image?.id === item.id}
              onClick={() => setSelected(item.id)}
            >
              <img src={imageUrl(item.id)} alt="" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function ProductPage() {
  const { id } = useParams();
  if (!z.uuid().safeParse(id).success || !id)
    return (
      <div className="store-container product-detail-page">
        <PageHeader title="Product unavailable" />
        <p>This product could not be found.</p>
        <Link to="/shop">Browse products</Link>
      </div>
    );
  return <ProductView id={id} />;
}
function ProductView({ id }: { id: string }) {
  const query = productApi.useProductDetailQuery(id, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const product = query.currentData;
  if (query.isLoading)
    return (
      <div className="store-container product-detail-page">
        <PageHeader title="Product" />
        <p role="status">Loading product…</p>
      </div>
    );
  if (query.isError || !product) {
    const status =
      query.error && 'status' in query.error ? query.error.status : undefined;
    return (
      <div className="store-container product-detail-page">
        <PageHeader title="Product unavailable" />
        <p role="alert">
          {status === 404
            ? 'This product is no longer available.'
            : 'We could not load this product. Please try again.'}
        </p>
        {status !== 404 && (
          <Button onClick={() => void query.refetch()}>Retry product</Button>
        )}
        <p>
          <Link to="/shop">Browse products</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="store-container product-detail-page">
      <div className="product-detail-layout">
        <Gallery product={product} />
        <section
          className="product-detail-copy"
          aria-label="Product information"
        >
          <PageHeader
            title={product.name}
            breadcrumbs={[
              { label: 'Home', to: '/' },
              { label: 'Marketplace', to: '/shop' },
              { label: product.name },
            ]}
          />
          <p className="product-detail-price">
            {displayPrice(product.priceMinor)}
          </p>
          <p className="product-description">{product.description}</p>
          <dl className="product-attributes">
            <dt>Brand</dt>
            <dd>{product.brand}</dd>
            <dt>Colour</dt>
            <dd>{product.colour}</dd>
            <dt>Size</dt>
            <dd>{product.sizeMetadata}</dd>
            <dt>Sold by</dt>
            <dd>
              {product.ownerType === 'company'
                ? 'TestStore'
                : 'Independent seller'}
            </dd>
          </dl>
          <p className="product-availability">
            {product.stock > 0
              ? `In stock · ${product.stock.toLocaleString('en-NG')} available`
              : 'Out of stock'}
          </p>
          <AddToBasket
            key={product.id}
            productId={product.id}
            priceMinor={product.priceMinor}
            stock={product.stock}
            refreshProduct={() => void query.refetch()}
          />
          <p className="product-stock-note">
            Adding to a basket does not reserve stock. Prices and availability
            are checked again when you make a change.
          </p>
        </section>
      </div>
    </div>
  );
}
