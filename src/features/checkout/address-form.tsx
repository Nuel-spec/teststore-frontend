import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { checkoutApi } from './api';
import { addressSchema } from './contracts';
import type { Address, DeliveryOption } from './contracts';
import { checkoutError } from './errors';

export function AddressForm({
  scope,
  option,
  busy,
  submit,
}: {
  scope: string;
  option: DeliveryOption;
  busy: boolean;
  submit: (address: Address) => void;
}) {
  const form = useForm<Address>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      recipient: '',
      phone: '',
      line1: '',
      line2: '',
      city: option.city,
      state: 'Lagos',
      country: 'NG',
    },
  });
  const addresses = checkoutApi.useAddressesQuery(scope, {
    skip: scope === 'guest',
  });
  const [save, saving] = checkoutApi.useSaveAddressMutation();
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [notice, setNotice] = useState('');
  const { errors } = form.formState;
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(submit)}
      className="checkout-form"
    >
      {scope !== 'guest' && (
        <div className="field">
          <label htmlFor="saved-address">Saved address</label>
          <select
            id="saved-address"
            defaultValue=""
            disabled={busy}
            onChange={(event) => {
              const found = addresses.data?.find(
                (address) => address.id === event.target.value,
              );
              if (found) {
                form.reset(addressSchema.parse(found));
              }
            }}
          >
            <option value="">Enter an address</option>
            {addresses.data?.map((address) => (
              <option value={address.id} key={address.id}>
                {address.recipient} — {address.line1}, {address.city}
              </option>
            ))}
          </select>
          {addresses.isLoading && <p role="status">Loading saved addresses…</p>}
          {addresses.isError && (
            <div role="alert">
              <p>
                Saved addresses could not be loaded. You can enter one below.
              </p>
              <Button
                variant="secondary"
                onClick={() => void addresses.refetch()}
              >
                Retry addresses
              </Button>
            </div>
          )}
        </div>
      )}
      <fieldset disabled={busy}>
        <legend>Delivery address</legend>
        <Field
          label="Recipient name"
          autoComplete="shipping name"
          {...form.register('recipient')}
          error={errors.recipient?.message}
        />
        <Field
          label="Phone number"
          type="tel"
          autoComplete="shipping tel"
          {...form.register('phone')}
          error={errors.phone?.message}
        />
        <Field
          label="Street address"
          autoComplete="shipping address-line1"
          {...form.register('line1')}
          error={errors.line1?.message}
        />
        <Field
          label="Address line 2 (optional)"
          autoComplete="shipping address-line2"
          {...form.register('line2')}
          error={errors.line2?.message}
        />
        <div className="checkout-fields">
          <Field
            label="City"
            autoComplete="shipping address-level2"
            {...form.register('city')}
            error={errors.city?.message}
          />
          <Field
            label="State"
            autoComplete="shipping address-level1"
            {...form.register('state')}
            error={errors.state?.message}
          />
          <Field label="Country" readOnly {...form.register('country')} />
        </div>
      </fieldset>
      <p>
        For this option, use {option.city}, Lagos, Nigeria. Street coverage is
        subject to confirmation.
      </p>
      {scope !== 'guest' && (
        <Button
          variant="secondary"
          disabled={busy || saving.isLoading || saveAttempted}
          onClick={() =>
            void form.handleSubmit(async (address) => {
              setSaveAttempted(true);
              try {
                await save({ scope, address }).unwrap();
                setNotice('Address saved to your account.');
              } catch (error) {
                setNotice(
                  `${checkoutError(error)} Check saved addresses before attempting another save.`,
                );
              }
            })()
          }
        >
          Save address to account
        </Button>
      )}
      {notice && <p role="status">{notice}</p>}
      <Button type="submit" disabled={busy || saving.isLoading}>
        {busy ? 'Requesting quote…' : 'Review quote'}
      </Button>
    </form>
  );
}
