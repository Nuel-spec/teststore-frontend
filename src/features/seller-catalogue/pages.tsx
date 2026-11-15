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

function useOwner(administrator = false) {
  const { user } = useSession();
  const access = sellerAccessApi.useSellerCapabilitiesQuery(undefined, {
    skip: administrator,
  });
  if (administrator)
    return user?.role === 'administrator' && user.verified
      ? { scope: user.id, sellerId: null, administrator: true }
      : undefined;
  return user &&
    access.currentData?.canSell &&
    access.currentData.status === 'approved'
    ? { scope: user.id, sellerId: access.currentData.sellerId }
    : undefined;
}
function cataloguePath(owner: SellerScope) {
  return owner.administrator ? '/admin/catalogue' : '/seller/products';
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
  administrator = false,
}: {
  inventory?: boolean;
  administrator?: boolean;
}) {
  const owner = useOwner(administrator);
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
  const valid = after === undefined || z.uuid().safeParse(after).success;
  const query = sellerCatalogueApi.useSellerProductsQuery(
    { ...owner, after, lowStock },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const path =
    inventory && !owner.administrator
      ? '/seller/inventory'
      : cataloguePath(owner);
  const data = query.currentData;
  return (
    <div className="page seller-catalogue">
      <PageHeader
        title={
          owner.administrator
            ? 'Catalogue'
            : inventory
              ? 'Inventory'
              : 'Products'
        }
        breadcrumbs={[
          {
            label: owner.administrator ? 'Admin' : 'Seller',
            to: owner.administrator ? '/admin' : '/seller',
          },
          { label: inventory ? 'Inventory' : 'Products' },
        ]}
        eyebrow={inventory ? 'Stock overview' : 'Your catalogue'}
        description={
          inventory
            ? 'Review available quantities and make deliberate stock adjustments.'
            : 'Manage your products, descriptions and images.'
        }
        action={
          <Link
            className="button button--primary"
            to={`${cataloguePath(owner)}/new`}
          >
            Add product
          </Link>
        }
      />
      {owner.administrator && (
        <Link to="/admin/categories">Manage active categories</Link>
      )}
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
            <h2>
              {owner.administrator
                ? 'Catalogue products'
                : inventory
                  ? 'Inventory levels'
                  : 'Your products'}
            </h2>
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
                <Link
                  to={lowStock || after ? path : `${cataloguePath(owner)}/new`}
                >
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
                        <Link to={`${cataloguePath(owner)}/${product.id}/edit`}>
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
                        to={`${cataloguePath(owner)}/${product.id}/edit${inventory ? '#stock' : ''}`}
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
export function SellerNewProductPage({
  administrator = false,
}: {
  administrator?: boolean;
}) {
  const owner = useOwner(administrator);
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
      navigate(`${cataloguePath(owner)}/${product.id}/edit`, { replace: true });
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
          { label: 'Products', to: cataloguePath(owner) },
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
export function SellerEditProductPage({
  administrator = false,
}: {
  administrator?: boolean;
}) {
  const owner = useOwner(administrator),
    { productId } = useParams();
  if (!productId || !z.uuid().safeParse(productId).success)
    return (
      <div className="page" role="alert">
        <h1>Invalid product link</h1>
        <Link to={administrator ? '/admin/catalogue' : '/seller/products'}>
          Back to products
        </Link>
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
          { label: 'Products', to: cataloguePath(owner) },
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
            return query.refetch().unwrap();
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
  refresh: () => Promise<SellerProductDetail>;
}) {
  const [update] = sellerCatalogueApi.useUpdateSellerProductMutation(),
    [stock] = sellerCatalogueApi.useAdjustSellerStockMutation(),
    [upload] = sellerCatalogueApi.useUploadSellerImageMutation(),
    [remove] = sellerCatalogueApi.useRemoveSellerImageMutation(),
    [publish] = sellerCatalogueApi.usePublishProductMutation();
  const [publication, setPublication] = useState<{
    published: boolean;
    expectedVersion: number;
  }>();
  const [floor, setFloor] = useState<{ version: number; published?: boolean }>({
    version: product.version,
    published: product.published,
  });
  const meetsFloor = (value: SellerProductDetail, minimum: typeof floor) =>
    value.version > minimum.version ||
    (value.version === minimum.version &&
      (minimum.published === undefined ||
        value.published === minimum.published));
  const [busy, setBusy] = useState(false),
    [imageUpload, setImageUpload] = useState(false),
    [recovery, setRecovery] = useState(false),
    [message, setMessage] = useState(''),
    [retry, setRetry] = useState<() => Promise<unknown>>();
  const owned = { ...owner, id: product.id },
    blocked =
      busy ||
      fetching ||
      recovery ||
      !meetsFloor(product, floor) ||
      product.version >= 4294967295;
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
      const result = await action();
      const receipt = z
        .object({
          version: z.number().int().positive(),
          published: z.boolean().optional(),
        })
        .safeParse(result);
      const nextFloor =
        receipt.success && receipt.data.version > floor.version
          ? receipt.data
          : floor;
      setFloor(nextFloor);
      setRecovery(true);
      const current = await refresh();
      if (!meetsFloor(current, nextFloor))
        throw new Error(
          'Product readback did not match the acknowledged change.',
        );
      setFloor({ version: current.version, published: current.published });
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
      const current = await refresh();
      if (!meetsFloor(current, floor))
        throw new Error(
          'Product readback is older than the acknowledged change.',
        );
      setFloor({ version: current.version, published: current.published });
      setPublication(undefined);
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
      {owner.administrator && (
        <section className="seller-catalogue-card">
          <h2>Administrator publication</h2>
          <p>
            Owner: {product.sellerId ?? 'Company'}. Content and image changes
            return this product to draft. Publishing requires an active
            category, an approved seller when applicable, and an image.
          </p>
          {publication === undefined ? (
            <Button
              disabled={blocked}
              onClick={() =>
                setPublication({
                  published: !product.published,
                  expectedVersion: product.version,
                })
              }
            >
              {product.published ? 'Review unpublish' : 'Review publication'}
            </Button>
          ) : (
            <div role="group" aria-label="Confirm publication">
              <p>
                Confirm {publication.published ? 'publishing' : 'unpublishing'}{' '}
                {product.name} at version {publication.expectedVersion}?
              </p>
              <Button
                disabled={
                  blocked || publication.expectedVersion !== product.version
                }
                onClick={() => {
                  const body = publication;
                  setPublication(undefined);
                  void perform(() =>
                    publish({
                      ...owned,
                      body,
                    }).unwrap(),
                  );
                }}
              >
                Confirm publication
              </Button>
              <Button onClick={() => setPublication(undefined)}>
                Cancel publication
              </Button>
            </div>
          )}
        </section>
      )}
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
