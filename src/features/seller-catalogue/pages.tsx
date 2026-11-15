import { useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { z } from 'zod';
import { useSession } from '../auth';
import { sellerAccessApi } from '../seller-access';
import { displayPrice } from '../catalogue/contracts';
import { uncertainChange } from '../basket/errors';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { catalogueError, sellerCatalogueApi } from './api';
import { ProductFormFields } from './product-form';
import { StockForm } from './stock';
import { ProductImages } from './images';
import type {
  ProductInput,
  SellerProductDetail,
  SellerScope,
} from './contracts';
import './seller-catalogue.css';

function useOwner() {
  const { user } = useSession();
  const access = sellerAccessApi.useSellerCapabilitiesQuery();
  return user &&
    access.currentData?.canSell &&
    access.currentData.status === 'approved'
    ? { scope: user.id, sellerId: access.currentData.sellerId }
    : undefined;
}
function LoadError({
  error,
  retry,
  busy,
}: {
  error: unknown;
  retry: () => void;
  busy?: boolean;
}) {
  return (
    <div className="seller-catalogue-card" role="alert">
      <p>{catalogueError(error)}</p>
      <Button variant="secondary" disabled={busy} onClick={retry}>
        Retry loading
      </Button>
    </div>
  );
}
export function SellerProductsPage({
  inventory = false,
}: {
  inventory?: boolean;
}) {
  const owner = useOwner();
  return owner ? (
    <ProductList
      key={`${owner.scope}-${inventory}`}
      owner={owner}
      inventory={inventory}
    />
  ) : null;
}
function ProductList({
  owner,
  inventory,
}: {
  owner: SellerScope;
  inventory: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const after = params.get('after') ?? undefined,
    lowStock = params.get('lowStock') === 'true';
  const valid = !after || z.uuid().safeParse(after).success;
  const query = sellerCatalogueApi.useSellerProductsQuery(
    { ...owner, after, lowStock },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const path = inventory ? '/seller/inventory' : '/seller/products';
  const data = query.currentData;
  return (
    <div className="page seller-catalogue">
      <PageHeader
        title={inventory ? 'Inventory' : 'Products'}
        breadcrumbs={[
          { label: 'Seller', to: '/seller' },
          { label: inventory ? 'Inventory' : 'Products' },
        ]}
        eyebrow={inventory ? 'Stock overview' : 'Your catalogue'}
        description={
          inventory
            ? 'Review available quantities and make deliberate stock adjustments.'
            : 'Manage your products, descriptions and images.'
        }
        action={
          <Link className="button button--primary" to="/seller/products/new">
            Add product
          </Link>
        }
      />
      <div className="seller-catalogue-toolbar">
        <label>
          <input
            type="checkbox"
            checked={lowStock}
            onChange={(event) =>
              setParams(event.target.checked ? { lowStock: 'true' } : {}, {
                flushSync: true,
              })
            }
          />{' '}
          Low stock only
        </label>
        <Button
          variant="secondary"
          disabled={query.isFetching || !valid}
          onClick={() => void query.refetch()}
        >
          Refresh {inventory ? 'inventory' : 'products'}
        </Button>
      </div>
      <p className="seller-catalogue-note">
        {inventory
          ? 'Low stock means available stock is at or below your threshold. Counts are for this page only; reserved quantities and stock history are unavailable.'
          : 'New products start as drafts with zero stock. Administrators publish products after review; product deletion is unavailable.'}
      </p>
      {!valid ? (
        <div role="alert">
          <p>The page cursor is invalid.</p>
          <Link to={path}>Open first page</Link>
        </div>
      ) : query.isError ? (
        <LoadError
          error={query.error}
          busy={query.isFetching}
          retry={() => void query.refetch()}
        />
      ) : query.isFetching ? (
        <p role="status">Loading {inventory ? 'inventory' : 'products'}…</p>
      ) : data ? (
        <>
          {inventory && (
            <div
              className="seller-stock-summary"
              aria-label="Current page stock summary"
            >
              <div>
                <span>Products on this page</span>
                <strong>{data.items.length}</strong>
              </div>
              <div>
                <span>Low stock on this page</span>
                <strong>
                  {
                    data.items.filter((p) => p.stock <= p.lowStockThreshold)
                      .length
                  }
                </strong>
              </div>
              <div>
                <span>Out of stock on this page</span>
                <strong>
                  {data.items.filter((p) => p.stock === 0).length}
                </strong>
              </div>
            </div>
          )}
          <section className="seller-catalogue-card">
            <h2>{inventory ? 'Inventory levels' : 'Your products'}</h2>
            {data.items.length === 0 ? (
              <div className="seller-catalogue-empty">
                <h3>
                  {lowStock
                    ? 'No low-stock products on this page'
                    : after
                      ? 'No more products'
                      : 'No products yet'}
                </h3>
                <p>
                  {lowStock
                    ? 'Clear the filter to review your catalogue.'
                    : 'Create a draft product, then add images and stock.'}
                </p>
                <Link to={lowStock || after ? path : '/seller/products/new'}>
                  {lowStock
                    ? 'View all products'
                    : after
                      ? 'Back to first page'
                      : 'Add your first product'}
                </Link>
              </div>
            ) : (
              <ul className="seller-product-list">
                {data.items.map((product) => (
                  <li key={product.id}>
                    <div>
                      <h3>
                        <Link to={`/seller/products/${product.id}/edit`}>
                          {product.name}
                        </Link>
                      </h3>
                      <p>
                        {product.brand} · {product.colour} ·{' '}
                        {product.sizeMetadata}
                      </p>
                      <small>
                        {displayPrice(product.priceMinor)} ·{' '}
                        {product.published ? 'Published' : 'Draft'}
                      </small>
                    </div>
                    <div className="seller-product-stock">
                      <span
                        className={`seller-stock-badge ${product.stock <= product.lowStockThreshold ? 'seller-stock-badge--low' : ''}`}
                      >
                        {product.stock === 0
                          ? 'Out of stock'
                          : product.stock <= product.lowStockThreshold
                            ? 'Low stock'
                            : 'In stock'}
                      </span>
                      <p>
                        <strong>{product.stock}</strong> available · threshold{' '}
                        {product.lowStockThreshold}
                      </p>
                      <Link
                        className="button button--secondary"
                        aria-label={`${inventory ? 'Adjust stock' : 'Edit product'}: ${product.name}`}
                        to={`/seller/products/${product.id}/edit${inventory ? '#stock' : ''}`}
                      >
                        {inventory ? 'Adjust stock' : 'Edit product'}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <nav
            className="seller-catalogue-pagination"
            aria-label="Product pages"
          >
            {after && (
              <Link to={`${path}${lowStock ? '?lowStock=true' : ''}`}>
                First page
              </Link>
            )}
            {data.nextCursor && (
              <Link
                to={`${path}?${new URLSearchParams({ after: data.nextCursor, ...(lowStock ? { lowStock: 'true' } : {}) })}`}
              >
                Next page
              </Link>
            )}
          </nav>
        </>
      ) : null}
    </div>
  );
}
export function SellerNewProductPage() {
  const owner = useOwner();
  return owner ? <NewProduct key={owner.scope} owner={owner} /> : null;
}
function NewProduct({ owner }: { owner: SellerScope }) {
  const navigate = useNavigate();
  const [create, mutation] =
    sellerCatalogueApi.useCreateSellerProductMutation();
  const [pending, setPending] = useState<{ body: ProductInput; key: string }>(),
    [message, setMessage] = useState('');
  async function submit(intent: { body: ProductInput; key: string }) {
    setPending(intent);
    setMessage('');
    try {
      const product = await create({ ...owner, ...intent }).unwrap();
      navigate(`/seller/products/${product.id}/edit`, { replace: true });
    } catch (error) {
      setMessage(catalogueError(error));
      if (!uncertainChange(error)) setPending(undefined);
    }
  }
  return (
    <div className="page seller-catalogue">
      <PageHeader
        title="Add a product"
        eyebrow="Catalogue"
        description="Create one product configuration, then add its images and stock."
        breadcrumbs={[
          { label: 'Products', to: '/seller/products' },
          { label: 'Add product' },
        ]}
      />
      <section className="seller-catalogue-card">
        <ProductFormFields
          blocked={!!pending || mutation.isLoading}
          onSubmit={(body) => submit({ body, key: crypto.randomUUID() })}
        />
      </section>
      {message && (
        <div className="seller-catalogue-card" role="alert">
          <p>{message}</p>
          {pending && (
            <>
              <p>
                Creation may have succeeded. Retry the same saved request to
                recover it; this does not create a second product. Keep this
                page open until resolved.
              </p>
              <Button
                disabled={mutation.isLoading}
                onClick={() => void submit(pending)}
              >
                Retry same product creation
              </Button>
            </>
          )}
        </div>
      )}
      <p className="seller-catalogue-note">
        The product will be a draft with zero stock. Image upload and stock
        adjustment are separate steps. Only administrators can publish.
      </p>
    </div>
  );
}
export function SellerEditProductPage() {
  const owner = useOwner(),
    { productId } = useParams();
  if (!productId || !z.uuid().safeParse(productId).success)
    return (
      <div className="page" role="alert">
        <h1>Invalid product link</h1>
        <Link to="/seller/products">Back to products</Link>
      </div>
    );
  return owner ? (
    <ProductEditor
      key={`${owner.scope}-${productId}`}
      owner={owner}
      id={productId}
    />
  ) : null;
}
function ProductEditor({ owner, id }: { owner: SellerScope; id: string }) {
  const query = sellerCatalogueApi.useSellerProductQuery(
    { ...owner, id },
    { refetchOnMountOrArgChange: true },
  );
  return (
    <div className="page seller-catalogue">
      <PageHeader
        title="Edit product"
        eyebrow="Catalogue"
        description="Review the current product before making changes."
        breadcrumbs={[
          { label: 'Products', to: '/seller/products' },
          { label: 'Edit product' },
        ]}
      />
      {query.isLoading ? (
        <p role="status">Loading product…</p>
      ) : query.isError ? (
        <LoadError
          error={query.error}
          busy={query.isFetching}
          retry={() => void query.refetch()}
        />
      ) : query.currentData ? (
        <Editor
          owner={owner}
          product={query.currentData}
          fetching={query.isFetching}
          refresh={async () => {
            await query.refetch().unwrap();
          }}
        />
      ) : null}
    </div>
  );
}
function Editor({
  owner,
  product,
  fetching,
  refresh,
}: {
  owner: SellerScope;
  product: SellerProductDetail;
  fetching: boolean;
  refresh: () => Promise<void>;
}) {
  const [update] = sellerCatalogueApi.useUpdateSellerProductMutation(),
    [stock] = sellerCatalogueApi.useAdjustSellerStockMutation(),
    [upload] = sellerCatalogueApi.useUploadSellerImageMutation(),
    [remove] = sellerCatalogueApi.useRemoveSellerImageMutation();
  const [busy, setBusy] = useState(false),
    [imageUpload, setImageUpload] = useState(false),
    [recovery, setRecovery] = useState(false),
    [message, setMessage] = useState(''),
    [retry, setRetry] = useState<() => Promise<unknown>>();
  const owned = { ...owner, id: product.id },
    blocked = busy || fetching || recovery || product.version >= 4294967295;
  async function perform(
    action: () => Promise<unknown>,
    replayable = false,
    uploadingImage = false,
  ) {
    setImageUpload(uploadingImage);
    setBusy(true);
    setMessage('');
    setRetry(undefined);
    try {
      await action();
      setRecovery(true);
      await refresh();
      setRecovery(false);
      setMessage('Change saved. Current product data has been refreshed.');
    } catch (error) {
      setRecovery(true);
      setMessage(catalogueError(error));
      if (replayable && uncertainChange(error)) setRetry(() => action);
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    setBusy(true);
    try {
      await refresh();
      setRecovery(false);
      setRetry(undefined);
      setMessage(
        'Current product loaded. Review its values before starting a new change.',
      );
    } catch (error) {
      setRecovery(true);
      setMessage(catalogueError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="seller-catalogue-toolbar">
        <p>
          <strong>{product.name}</strong> ·{' '}
          <span className="seller-stock-badge">
            {product.published ? 'Published' : 'Draft'}
          </span>{' '}
          · Version {product.version}
        </p>
        <Button
          variant="secondary"
          disabled={busy || fetching}
          onClick={() => void reload()}
        >
          Refresh product
        </Button>
      </div>
      {message && !imageUpload && (
        <div
          className="seller-action-review"
          role={recovery ? 'alert' : 'status'}
        >
          <p>{message}</p>
          {recovery && (
            <>
              <p>
                Further changes are locked. Refresh and review the product,
                images and stock before making a new change. Image and content
                changes must not be blindly repeated.
              </p>
              {retry && (
                <Button
                  disabled={busy || fetching}
                  onClick={() => void perform(retry, true)}
                >
                  Retry same stock adjustment
                </Button>
              )}
            </>
          )}
        </div>
      )}
      {product.version >= 4294967295 && (
        <p role="alert">
          This product has reached its version limit. Contact support.
        </p>
      )}
      <div className="seller-editor-grid">
        <section className="seller-catalogue-card">
          <h2>Product details</h2>
          <ProductFormFields
            key={product.version}
            product={product}
            blocked={blocked}
            onSubmit={(body) =>
              perform(() =>
                update({
                  ...owned,
                  body: { ...body, expectedVersion: product.version },
                }).unwrap(),
              )
            }
          />
        </section>
        <ProductImages
          key={product.version}
          owner={owner}
          product={product}
          blocked={blocked}
          uploading={imageUpload && busy}
          feedback={imageUpload ? message : ''}
          failed={recovery}
          onUpload={(file, alt) =>
            perform(
              () =>
                upload({
                  ...owned,
                  file,
                  alt,
                  expectedVersion: product.version,
                }).unwrap(),
              false,
              true,
            )
          }
          onRemove={(imageId) =>
            perform(() =>
              remove({
                ...owned,
                imageId,
                expectedVersion: product.version,
              }).unwrap(),
            )
          }
        />
      </div>
      <StockForm
        key={`stock-${product.version}`}
        product={product}
        blocked={blocked}
        onSubmit={(body) => {
          const input = {
            ...owned,
            body: { ...body, expectedVersion: product.version },
            key: crypto.randomUUID(),
          };
          return perform(() => stock(input).unwrap(), true);
        }}
      />
    </>
  );
}
