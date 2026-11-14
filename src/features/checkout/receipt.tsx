import { checkoutApi } from './api';
import { checkoutError } from './errors';
import { Button } from '../../shared/ui/button';
import type { OrderOwner } from './contracts';

export function CheckoutReceipt({ owner }: { owner: OrderOwner }) {
  const receipt = checkoutApi.useCheckoutReceiptQuery(owner);
  if (receipt.isLoading) return <p role="status">Loading receipt…</p>;
  if (!receipt.data || receipt.isError)
    return (
      <div role="alert">
        <p>{checkoutError(receipt.error)}</p>
        <Button onClick={() => void receipt.refetch()}>Retry receipt</Button>
      </div>
    );
  return (
    <>
      {receipt.data.provider !== 'paystack_live' && (
        <p role="status">
          {receipt.data.provider === 'fake'
            ? 'FAKE receipt: synthetic payment only; no money transferred.'
            : 'TEST receipt: not evidence of a live payment.'}
        </p>
      )}
      <p>
        <a
          className="button button--secondary"
          href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({ data: receipt.data }, null, 2))}`}
          download={`receipt-${owner.id}.json`}
        >
          Download JSON receipt
        </a>
      </p>
    </>
  );
}
