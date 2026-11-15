import { useState } from 'react';
import { Link } from 'react-router-dom';
import { contentApi } from './api';
import { env } from '../../shared/config/env';
import { Button } from '../../shared/ui/button';
import './content.css';
export function StorefrontPromotions() {
  const [after, setAfter] = useState<string>(),
    q = contentApi.usePublicBannersQuery({ after });
  return (
    <section className="admin-content" aria-label="Store promotions">
      {q.isError ? (
        <div role="alert">
          <p>Promotions could not be loaded.</p>
          <Button onClick={() => void q.refetch()}>Retry promotions</Button>
        </div>
      ) : (
        q.currentData && (
          <>
            {q.currentData.items.map((b) => (
              <article className="content-card" key={b.id}>
                <h2>{b.title}</h2>
                <p className="content-message">{b.body}</p>
                <img
                  className="promotion-image"
                  loading="lazy"
                  alt=""
                  src={`${env.VITE_API_BASE_URL.replace(/\/$/, '')}/api/v1/products/${b.imageProductId}/images/${b.imageId}`}
                />
                <Link
                  to={
                    b.targetType === 'product'
                      ? `/products/${b.targetId}`
                      : `/shop?categoryId=${b.targetId}`
                  }
                >
                  Explore {b.title}
                </Link>
              </article>
            ))}
            <div className="content-toolbar">
              {after && (
                <Button onClick={() => setAfter(undefined)}>
                  First promotions
                </Button>
              )}
              {q.currentData.nextCursor && (
                <Button
                  onClick={() =>
                    setAfter(q.currentData!.nextCursor ?? undefined)
                  }
                >
                  More promotions
                </Button>
              )}
            </div>
          </>
        )
      )}
    </section>
  );
}
