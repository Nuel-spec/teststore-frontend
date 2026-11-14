import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { displayPrice } from '../catalogue/contracts';
import { useSession } from '../auth';
import { basketApi } from './api';
import { basketError, uncertainChange } from './errors';
import { useBasketScope } from './scope';
import type { Basket, BasketItem, ItemChange, ItemRemoval } from './contracts';
import './basket.css';

type Attempt =
  { kind: 'set'; args: ItemChange } | { kind: 'remove'; args: ItemRemoval };

function BasketRow({
  item,
  basket,
  scope,
  index,
}: {
  item: BasketItem;
  basket: Basket;
  scope: string;
  index: number;
}) {
  const [setItem] = basketApi.useSetItemMutation();
  const [remove] = basketApi.useRemoveItemMutation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<Attempt | undefined>();
  const name = item.name ?? `Unavailable item ${index + 1}`;
  const form = useForm({
    resolver: zodResolver(
      z.object({ quantity: z.number().int().min(1).max(99) }),
    ),
    values: { quantity: item.quantity },
  });
  async function perform(operation: Attempt) {
    setPending(true);
    setError('');
    try {
      if (operation.kind === 'set') await setItem(operation.args).unwrap();
      else await remove(operation.args).unwrap();
      setAttempt(undefined);
    } catch (failure) {
      setError(basketError(failure));
      setAttempt(uncertainChange(failure) ? operation : undefined);
    } finally {
      setPending(false);
    }
  }
  function change(quantity: number, expectedPriceMinor: number) {
    return perform({
      kind: 'set',
      args: {
        scope,
        basketId: basket.id,
        productId: item.productId,
        quantity,
        expectedVersion: basket.version,
        expectedPriceMinor,
        key: crypto.randomUUID(),
      },
    });
  }
  return (
    <article className="basket-item" aria-label={name}>
      <div>
        <h2>
          {item.name ? (
            <Link to={`/products/${item.productId}`}>{name}</Link>
          ) : (
            name
          )}
        </h2>
        <p>
          {item.currentPriceMinor === null
            ? 'Currently unavailable'
            : `${displayPrice(item.currentPriceMinor)} each`}
        </p>
        {!item.available && (
          <p className="field-error">
            This item or quantity is unavailable. Reduce the quantity or remove
            it.
          </p>
        )}
        {item.priceChanged && (
          <div className="basket-price-notice">
            <p>
              The price changed from {displayPrice(item.acknowledgedPriceMinor)}{' '}
              to{' '}
              {item.currentPriceMinor === null
                ? 'unavailable'
                : displayPrice(item.currentPriceMinor)}
              . Review and accept the current price to keep this item.
            </p>
            <Button
              variant="secondary"
              disabled={
                pending || Boolean(attempt) || item.currentPriceMinor === null
              }
              onClick={form.handleSubmit(({ quantity }) => {
                if (item.currentPriceMinor !== null)
                  return change(quantity, item.currentPriceMinor);
              })}
            >
              Accept current price
            </Button>
          </div>
        )}
      </div>
      <div>
        <form
          className="basket-quantity"
          noValidate
          onSubmit={form.handleSubmit(({ quantity }) =>
            change(quantity, item.acknowledgedPriceMinor),
          )}
        >
          <Field
            label={`Quantity for ${name}`}
            type="number"
            min={1}
            max={99}
            {...form.register('quantity', { valueAsNumber: true })}
            error={form.formState.errors.quantity?.message}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={
              pending ||
              Boolean(attempt) ||
              item.priceChanged ||
              item.currentPriceMinor === null
            }
          >
            Update quantity
          </Button>
        </form>
        <Button
          variant="secondary"
          disabled={pending || Boolean(attempt)}
          onClick={() =>
            void perform({
              kind: 'remove',
              args: {
                scope,
                basketId: basket.id,
                productId: item.productId,
                expectedVersion: basket.version,
                key: crypto.randomUUID(),
              },
            })
          }
        >
          Remove {name}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {attempt && (
        <div className="basket-actions">
          <Button disabled={pending} onClick={() => void perform(attempt)}>
            Retry same change
          </Button>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setAttempt(undefined);
              setError('Review the latest basket before making a new change.');
            }}
          >
            Review before a new change
          </Button>
        </div>
      )}
    </article>
  );
}

function MergeGuest({
  basket,
  guest,
  scope,
  refresh,
  completed,
}: {
  basket: Basket;
  guest: Basket;
  scope: string;
  refresh: () => void;
  completed: () => void;
}) {
  const [merge, state] = basketApi.useMergeGuestMutation();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<
    | {
        scope: string;
        basketId: string;
        expectedVersion: number;
        expectedGuestVersion: number;
        key: string;
      }
    | undefined
  >();
  async function submit(input: NonNullable<typeof attempt>) {
    setError('');
    try {
      await merge(input).unwrap();
      setAttempt(undefined);
      completed();
    } catch (failure) {
      setError(basketError(failure));
      setAttempt(uncertainChange(failure) ? input : undefined);
      refresh();
    }
  }
  return (
    <section className="basket-merge" aria-label="Transfer guest basket">
      <h2>Keep your guest items</h2>
      <p>
        Your guest basket has {guest.items.length} product
        {guest.items.length === 1 ? '' : 's'}. Transfer them to your account
        basket to keep them across visits. Matching quantities are combined; the
        guest basket is consumed after transfer.
      </p>
      <details className="basket-guest-preview">
        <summary>Review guest items before transfer</summary>
        <div className="basket-items">
          {guest.items.map((item, index) => (
            <BasketRow
              key={item.productId}
              item={item}
              basket={guest}
              scope="guest"
              index={index}
            />
          ))}
        </div>
      </details>
      <Button
        disabled={state.isLoading}
        onClick={() =>
          void submit(
            attempt ?? {
              scope,
              basketId: basket.id,
              expectedVersion: basket.version,
              expectedGuestVersion: guest.version,
              key: crypto.randomUUID(),
            },
          )
        }
      >
        {state.isLoading
          ? 'Transferring…'
          : attempt
            ? 'Retry same transfer'
            : 'Transfer guest items to my account basket'}
      </Button>
      {attempt && (
        <Button
          variant="secondary"
          disabled={state.isLoading}
          onClick={() => {
            setAttempt(undefined);
            refresh();
          }}
        >
          Review before a new transfer
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function BasketPage() {
  const scope = useBasketScope();
  const session = useSession();
  const skip =
    scope === 'forbidden' ||
    scope === 'checking' ||
    scope === 'session-unavailable';
  const query = basketApi.useBasketQuery(scope, {
    skip,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const guest = basketApi.useBasketQuery('guest', {
    skip: scope === 'guest' || skip,
    refetchOnMountOrArgChange: true,
  });
  const [message, setMessage] = useState('');
  const basket = query.currentData;
  return (
    <div className="store-container basket-page">
      <PageHeader
        title="Your basket"
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Basket' }]}
      />
      {session.notice && <p role="alert">{session.notice}</p>}
      {scope === 'guest' && (
        <p className="basket-session-note">
          Guest basket access lasts for this page session.{' '}
          <Link to="/login?returnTo=%2Fbasket">Sign in</Link> and transfer items
          to keep them across visits. Refreshing the page ends guest access.
        </p>
      )}
      {scope === 'checking' ? (
        <p role="status">Checking your account…</p>
      ) : scope === 'session-unavailable' ? (
        <Button onClick={session.retryAccount}>Retry account</Button>
      ) : scope === 'forbidden' ? (
        <p role="alert">Use a customer account to manage a basket.</p>
      ) : query.isLoading ? (
        <p role="status">Loading basket…</p>
      ) : query.isError ? (
        <div role="alert">
          <p>{basketError(query.error)}</p>
          <Button onClick={() => void query.refetch()}>Retry basket</Button>
        </div>
      ) : (
        <>
          {message && <p role="status">{message}</p>}
          {basket && guest.data && guest.data.items.length > 0 && (
            <MergeGuest
              basket={basket}
              guest={guest.data}
              scope={scope}
              refresh={() => {
                void query.refetch();
                void guest.refetch();
              }}
              completed={() =>
                setMessage('Guest items transferred to your account basket.')
              }
            />
          )}
          {guest.isError && (
            <p role="alert">
              Your account basket is available, but guest items could not be
              loaded.{' '}
              <Button variant="secondary" onClick={() => void guest.refetch()}>
                Retry guest basket
              </Button>
            </p>
          )}
          {!basket?.items.length ? (
            <section className="basket-empty">
              <h2>Your basket is empty</h2>
              <p>Explore the marketplace to find something you like.</p>
              <Link className="button button--primary" to="/shop">
                Browse products
              </Link>
            </section>
          ) : (
            <div className="basket-layout">
              <div className="basket-items">
                {basket.items.map((item, index) => (
                  <BasketRow
                    key={item.productId}
                    item={item}
                    basket={basket}
                    scope={scope}
                    index={index}
                  />
                ))}
              </div>
              <aside className="basket-summary" aria-label="Basket summary">
                <h2>Basket summary</h2>
                <dl>
                  <dt>Current item subtotal</dt>
                  <dd>
                    {basket.itemsSubtotalMinor === null
                      ? 'Unavailable'
                      : displayPrice(basket.itemsSubtotalMinor)}
                  </dd>
                </dl>
                <p>
                  Prices and availability are checked again for every change.
                  Items are not reserved.
                </p>
                {!basket.canQuote && (
                  <p className="field-error">
                    Review unavailable items or changed prices before proceeding
                    with a purchase.
                  </p>
                )}
                <Button
                  variant="secondary"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  Refresh basket
                </Button>
                <Link to="/shop">Continue shopping</Link>
                {basket.canQuote && !query.isFetching && (
                  <Link className="button button--primary" to="/checkout">
                    Proceed to checkout
                  </Link>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}
