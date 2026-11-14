import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import type { CatalogueQuery, Category } from './contracts';
import { moneyToMinor } from './money';

const price = z
  .string()
  .trim()
  .refine(
    (value) =>
      value === '' ||
      (/^\d+(?:\.\d{1,2})?$/.test(value) &&
        (moneyToMinor(value) ?? Infinity) <= 1_000_000_000_000),
    'Enter a nonnegative NGN price with at most two decimal places.',
  );
const filtersSchema = z
  .object({
    categoryId: z.union([z.literal(''), z.uuid()]),
    search: z.string().trim().max(100),
    brand: z.string().trim().max(80),
    colour: z.string().trim().max(80),
    size: z.string().trim().max(80),
    minPrice: price,
    maxPrice: price,
  })
  .superRefine((values, context) => {
    const min = moneyToMinor(values.minPrice),
      max = moneyToMinor(values.maxPrice);
    if (min !== undefined && max !== undefined && min > max)
      context.addIssue({
        code: 'custom',
        path: ['maxPrice'],
        message: 'Maximum price must be at least the minimum price.',
      });
  });
type FilterValues = z.infer<typeof filtersSchema>;
function priceInput(minor: number | undefined) {
  return minor === undefined
    ? ''
    : `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}

export function CatalogueFilters({
  query,
  categories,
  apply,
}: {
  query: CatalogueQuery;
  categories: readonly Category[];
  apply: (values: FilterValues) => void;
}) {
  const form = useForm({
    resolver: zodResolver(filtersSchema),
    defaultValues: {
      categoryId: query.categoryId ?? '',
      search: query.search ?? '',
      brand: query.brand ?? '',
      colour: query.colour ?? '',
      size: query.size ?? '',
      minPrice: priceInput(query.minPrice),
      maxPrice: priceInput(query.maxPrice),
    },
  });
  return (
    <form
      className="catalogue-filters"
      aria-label="Catalogue filters"
      onSubmit={form.handleSubmit(apply)}
      noValidate
    >
      <h2>Refine your finds</h2>
      <div className="field">
        <label htmlFor="filter-category">Category</label>
        <select id="filter-category" {...form.register('categoryId')}>
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <Field
        label="Product name"
        {...form.register('search')}
        error={form.formState.errors.search?.message}
      />
      <Field
        label="Brand"
        {...form.register('brand')}
        error={form.formState.errors.brand?.message}
      />
      <fieldset>
        <legend>Price range (NGN)</legend>
        <Field
          label="Minimum price"
          inputMode="decimal"
          {...form.register('minPrice')}
          error={form.formState.errors.minPrice?.message}
        />
        <Field
          label="Maximum price"
          inputMode="decimal"
          {...form.register('maxPrice')}
          error={form.formState.errors.maxPrice?.message}
        />
      </fieldset>
      <Field
        label="Colour"
        {...form.register('colour')}
        error={form.formState.errors.colour?.message}
      />
      <Field
        label="Size"
        {...form.register('size')}
        error={form.formState.errors.size?.message}
      />
      <p>Brand, colour and size match the catalogue’s exact values.</p>
      <Button type="submit">Apply filters</Button>
    </form>
  );
}
