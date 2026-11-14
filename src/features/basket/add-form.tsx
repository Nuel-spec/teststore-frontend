import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { basketApi } from './api';
import { basketError, uncertainChange } from './errors';
import { useBasketScope } from './scope';
import type { ItemChange } from './contracts';
import { useSession } from '../auth';

export function AddToBasket({
  productId,
  priceMinor,
  stock,
  refreshProduct,
}: {
  productId: string;
  priceMinor: number;
  stock: number;
  refreshProduct: () => void;
}) {
  const scope = useBasketScope();
  const session = useSession();
  const [create] = basketApi.useCreateBasketMutation();
  const [load] = basketApi.useLazyBasketQuery();
  const [setItem] = basketApi.useSetItemMutation();
  const [attempt, setAttempt] = useState<ItemChange | undefined>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [retrying, setRetrying] = useState(false);
  const form = useForm({
    resolver: zodResolver(
      z.object({
        quantity: z
          .number()
          .int()
          .min(1, 'Choose at least one item.')
          .max(
            Math.max(1, Math.min(99, stock)),
            'Choose a quantity within available stock (maximum 99).',
          ),
      }),
    ),
    defaultValues: { quantity: 1 },
  });
  async function submit(operation: ItemChange) {
    setError('');
    setMessage('');
    try {
      await setItem(operation).unwrap();
      setAttempt(undefined);
      setMessage('Added to your basket.');
    } catch (failure) {
      setError(basketError(failure));
      setAttempt(uncertainChange(failure) ? operation : undefined);
      if (!uncertainChange(failure)) refreshProduct();
    }
  }
  if (scope === 'forbidden')
    return <p>Sign in with a customer account to add products to a basket.</p>;
  if (scope === 'checking') return <p role="status">Checking your account…</p>;
  if (scope === 'session-unavailable')
    return (
      <div role="alert">
        <p>{session.notice}</p>
        <Button onClick={session.retryAccount}>Retry account</Button>
      </div>
    );
  return (
    <div className="add-to-basket">
      <form
        noValidate
        onSubmit={form.handleSubmit(async ({ quantity }) => {
          setError('');
          setMessage('');
          try {
            if (stock < 1) return;
            const owner = await create(scope).unwrap();
            const basket = await load(scope).unwrap();
            if (!basket || basket.id !== owner.id)
              throw new Error('Basket unavailable');
            const absolute =
              quantity +
              (basket.items.find((item) => item.productId === productId)
                ?.quantity ?? 0);
            if (absolute > Math.min(99, stock)) {
              setError(
                'The combined quantity exceeds available stock or the 99-unit limit. Review your basket.',
              );
              return;
            }
            const operation: ItemChange = {
              scope,
              basketId: basket.id,
              productId,
              quantity: absolute,
              expectedVersion: basket.version,
              expectedPriceMinor: priceMinor,
              key: crypto.randomUUID(),
            };
            setAttempt(operation);
            await submit(operation);
          } catch (failure) {
            setError(basketError(failure));
          }
        })}
      >
        <Field
          label="Quantity to add"
          type="number"
          min={1}
          max={Math.min(99, stock)}
          {...form.register('quantity', { valueAsNumber: true })}
          error={form.formState.errors.quantity?.message}
        />
        <Button
          type="submit"
          disabled={
            stock < 1 ||
            form.formState.isSubmitting ||
            retrying ||
            Boolean(attempt)
          }
        >
          {form.formState.isSubmitting ? 'Adding…' : 'Add to basket'}
        </Button>
      </form>
      {scope === 'guest' && (
        <p className="basket-session-note">
          Guest basket access lasts for this page session. Sign in and transfer
          items to keep them across visits.
        </p>
      )}
      {message && (
        <p role="status">
          {message} <Link to="/basket">View basket</Link>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {attempt && !form.formState.isSubmitting && (
        <div className="basket-actions">
          <Button
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await submit(attempt);
              } finally {
                setRetrying(false);
              }
            }}
          >
            Retry same change
          </Button>
          <Button
            variant="secondary"
            disabled={retrying}
            onClick={() => {
              setAttempt(undefined);
              refreshProduct();
            }}
          >
            Review before a new change
          </Button>
        </div>
      )}
    </div>
  );
}
