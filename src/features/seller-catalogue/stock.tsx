import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { stockInputSchema } from './contracts';
import type { SellerProduct, StockInput } from './contracts';

export function StockForm({
  product,
  blocked,
  onSubmit,
}: {
  product: SellerProduct;
  blocked: boolean;
  onSubmit: (body: StockInput) => Promise<void>;
}) {
  const form = useForm<StockInput>({
    resolver: zodResolver(stockInputSchema),
    defaultValues: { delta: 0, reasonCode: 'restock' },
  });
  const [review, setReview] = useState<StockInput>();
  const next = review ? product.stock + review.delta : product.stock;
  return (
    <section
      className="seller-catalogue-card"
      id="stock"
      aria-labelledby="stock-title"
    >
      <h2 id="stock-title">Adjust stock</h2>
      <p>
        Available stock: <strong>{product.stock}</strong> · Low-stock threshold:{' '}
        {product.lowStockThreshold}
      </p>
      <p>
        Add a positive quantity to restock, or a negative quantity to remove
        stock. Stock-only changes preserve publication.
      </p>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => setReview(values))}
      >
        <fieldset disabled={blocked || !!review}>
          <legend>Stock adjustment</legend>
          <div className="seller-product-fields">
            <Field
              label="Quantity adjustment"
              type="number"
              step={1}
              min={-1_000_000_000}
              max={1_000_000_000}
              {...form.register('delta', { valueAsNumber: true })}
              error={form.formState.errors.delta?.message}
            />
            <div className="field">
              <label htmlFor="stock-reason">Reason</label>
              <select id="stock-reason" {...form.register('reasonCode')}>
                <option value="restock">Restock</option>
                <option value="correction">Correction</option>
                <option value="damage">Damage</option>
              </select>
            </div>
          </div>
          <Button type="submit" variant="secondary">
            Review adjustment
          </Button>
        </fieldset>
      </form>
      {review && (
        <div
          className="seller-action-review"
          role="group"
          aria-label="Confirm stock adjustment"
        >
          <p>
            Change available stock from <strong>{product.stock}</strong> to{' '}
            <strong>{next}</strong> ({review.delta > 0 ? '+' : ''}
            {review.delta}, {review.reasonCode})?
          </p>
          {(next < 0 || next > 1_000_000_000) && (
            <p role="alert">
              This adjustment is outside the permitted stock range.
            </p>
          )}
          <div className="seller-catalogue-actions">
            <Button
              disabled={blocked || next < 0 || next > 1_000_000_000}
              onClick={() => void onSubmit(review)}
            >
              Confirm stock adjustment
            </Button>
            <Button
              variant="secondary"
              disabled={blocked}
              onClick={() => setReview(undefined)}
            >
              Cancel adjustment
            </Button>
          </div>
        </div>
      )}
      <p className="seller-catalogue-note">
        The server checks current availability and active reservations.
        Reservation totals, stock history and notifications are not available
        here.
      </p>
    </section>
  );
}
