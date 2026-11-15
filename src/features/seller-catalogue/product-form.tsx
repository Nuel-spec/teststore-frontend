import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { catalogueApi } from '../catalogue/api';
import type { Category } from '../catalogue/contracts';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { productFormSchema, toMinor } from './contracts';
import type { ProductForm, ProductInput, SellerProduct } from './contracts';

type Props = {
  product?: SellerProduct;
  blocked: boolean;
  onSubmit: (body: ProductInput) => Promise<void>;
};
export function ProductFormFields(props: Props) {
  const categories = catalogueApi.useCategoriesQuery();
  if (categories.isError)
    return (
      <div role="alert">
        <p>Categories could not be loaded.</p>
        <Button
          variant="secondary"
          disabled={categories.isFetching}
          onClick={() => void categories.refetch()}
        >
          Retry categories
        </Button>
      </div>
    );
  if (categories.isFetching || !categories.currentData)
    return <p role="status">Loading categories…</p>;
  if (categories.currentData.length === 0)
    return (
      <p role="status">
        No active categories are available. Contact support before creating or
        editing a product.
      </p>
    );
  return (
    <ProductFormWithCategories {...props} categories={categories.currentData} />
  );
}
function ProductFormWithCategories({
  product,
  blocked,
  onSubmit,
  categories,
}: Props & { categories: Category[] }) {
  const form = useForm<ProductForm>({
    resolver: zodResolver(productFormSchema),
    defaultValues: product
      ? {
          categoryId: product.categoryId,
          name: product.name,
          description: product.description,
          price: (product.priceMinor / 100).toFixed(2),
          brand: product.brand,
          colour: product.colour,
          sizeMetadata: product.sizeMetadata,
          lowStockThreshold: product.lowStockThreshold,
        }
      : {
          categoryId: '',
          name: '',
          description: '',
          price: '',
          brand: '',
          colour: '',
          sizeMetadata: '',
          lowStockThreshold: 0,
        },
  });
  const errors = form.formState.errors;
  return (
    <form
      className="seller-product-form"
      noValidate
      onSubmit={form.handleSubmit(async (values) => {
        const { price, ...rest } = values;
        await onSubmit({ ...rest, priceMinor: toMinor(price) });
      })}
    >
      <fieldset disabled={blocked}>
        <legend>Product information</legend>
        <Field
          label="Product name"
          maxLength={150}
          {...form.register('name')}
          error={errors.name?.message}
        />
        <div className="field">
          <label htmlFor="product-description">Description</label>
          <textarea
            id="product-description"
            rows={5}
            maxLength={5000}
            {...form.register('description')}
            aria-invalid={!!errors.description}
            aria-describedby={
              errors.description ? 'description-error' : undefined
            }
          />
          {errors.description && (
            <span id="description-error" className="field-error" role="alert">
              {errors.description.message}
            </span>
          )}
        </div>
        <div className="seller-product-fields">
          <div className="field">
            <label htmlFor="product-category">Category</label>
            <select
              id="product-category"
              {...form.register('categoryId')}
              aria-invalid={!!errors.categoryId}
              aria-describedby={
                errors.categoryId ? 'category-error' : undefined
              }
            >
              <option value="">Choose an active category</option>
              {product &&
                !categories.some((c) => c.id === product.categoryId) && (
                  <option value={product.categoryId} disabled>
                    Previous category (inactive)
                  </option>
                )}
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {errors.categoryId && (
              <span id="category-error" className="field-error" role="alert">
                {errors.categoryId.message}
              </span>
            )}
          </div>
          <Field
            label="Brand"
            maxLength={80}
            {...form.register('brand')}
            error={errors.brand?.message}
          />
          <Field
            label="Colour"
            maxLength={80}
            {...form.register('colour')}
            error={errors.colour?.message}
          />
          <Field
            label="Size description"
            maxLength={80}
            {...form.register('sizeMetadata')}
            error={errors.sizeMetadata?.message}
          />
          <Field
            label="Price in NGN"
            inputMode="decimal"
            {...form.register('price')}
            error={errors.price?.message}
          />
          <Field
            label="Low-stock threshold"
            type="number"
            min={0}
            max={1_000_000_000}
            step={1}
            {...form.register('lowStockThreshold', { valueAsNumber: true })}
            error={errors.lowStockThreshold?.message}
          />
        </div>
        <p>
          Colour and size describe one product configuration. Stock is adjusted
          separately. Content changes return the product to draft for
          administrator review.
        </p>
        <Button type="submit">
          {product ? 'Save product changes' : 'Create draft product'}
        </Button>
      </fieldset>
    </form>
  );
}
