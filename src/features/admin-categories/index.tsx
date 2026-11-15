import { useState } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { baseApi } from '../../shared/api/base-api';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { useSession } from '../auth';
import { catalogueApi } from '../catalogue/api';
import { categorySchema } from '../catalogue/contracts';
import '../admin-finance/finance.css';
const fields = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100),
  active: z.boolean(),
  ack: z
    .boolean()
    .refine(
      Boolean,
      'Review category availability and affected products before confirming.',
    ),
});
const response = categorySchema.extend({ active: z.boolean() });
type Intent = {
  id?: string;
  body: {
    name: string;
    slug: string;
    active?: boolean;
    expectedVersion?: number;
  };
};
const api = baseApi
  .enhanceEndpoints({
    addTagTypes: ['PublicCatalogue', 'SellerProducts', 'Categories'],
  })
  .injectEndpoints({
    endpoints: (build) => ({
      saveCategory: build.mutation<
        z.infer<typeof response>,
        { scope: string; intent: Intent }
      >({
        async queryFn({ intent }, _api, _options, request) {
          const r = await request({
            url: `/api/v1/admin/categories${intent.id ? `/${intent.id}` : ''}`,
            method: intent.id ? 'PATCH' : 'POST',
            body: intent.body,
          });
          if (r.error)
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'Category outcome unavailable.',
              },
            };
          const p = z.object({ data: response }).safeParse(r.data);
          return p.success &&
            (!intent.id || p.data.data.id === intent.id) &&
            p.data.data.name === intent.body.name &&
            p.data.data.slug === intent.body.slug &&
            p.data.data.active === (intent.body.active ?? true) &&
            p.data.data.version === (intent.body.expectedVersion ?? 0) + 1
            ? { data: p.data.data }
            : {
                error: {
                  status: 'CUSTOM_ERROR',
                  error: 'Category response mismatch.',
                },
              };
        },
        invalidatesTags: ['PublicCatalogue', 'SellerProducts', 'Categories'],
      }),
    }),
  });
export function AdminCategoriesPage() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? (
    <Categories key={user.id} scope={user.id} />
  ) : null;
}
function Categories({ scope }: { scope: string }) {
  const q = catalogueApi.useCategoriesQuery(undefined, {
      refetchOnMountOrArgChange: true,
    }),
    [save, result] = api.useSaveCategoryMutation(),
    [intent, setIntent] = useState<Intent>(),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [epoch, setEpoch] = useState(0);
  async function submit() {
    if (!intent) return;
    setIntent(undefined);
    setMessage('');
    try {
      await save({ scope, intent }).unwrap();
      setLocked(true);
      await q.refetch().unwrap();
      setLocked(false);
      setEpoch((v) => v + 1);
      setMessage('Category saved. Active categories refreshed.');
    } catch {
      setLocked(true);
      setMessage(
        'The category outcome could not be confirmed. Do not repeat creation or an old version blindly. Refresh and review the active directory and any confirmed receipt first.',
      );
    }
  }
  return (
    <div className="page staff-finance">
      <PageHeader
        title="Categories"
        description="Administrator category availability and versioned content."
        breadcrumbs={[
          { label: 'Catalogue', to: '/admin/catalogue' },
          { label: 'Categories' },
        ]}
      />
      <Link to="/admin/catalogue">Back to catalogue</Link>
      <Button
        disabled={q.isFetching || result.isLoading}
        onClick={() => {
          setIntent(undefined);
          void q
            .refetch()
            .unwrap()
            .then(() => {
              setLocked(false);
              setEpoch((v) => v + 1);
              setMessage(
                'Active categories refreshed. Review before a new operation.',
              );
            })
            .catch(() => setMessage('Categories could not be refreshed.'));
        }}
      >
        Refresh active categories
      </Button>
      {message && <p role={locked ? 'alert' : 'status'}>{message}</p>}
      {intent && (
        <section
          className="finance-card"
          role="group"
          aria-label="Confirm category"
        >
          <h2>Confirm category {intent.id ? 'update' : 'creation'}</h2>
          <p>
            {intent.body.name} · {intent.body.slug} ·{' '}
            {intent.body.active === false ? 'Deactivate' : 'Active'}
          </p>
          <p>
            Deactivating removes the category from active discovery and can hide
            products. No inactive-category directory or reactivation read is
            available here.
          </p>
          <Button
            disabled={result.isLoading || locked}
            onClick={() => void submit()}
          >
            Confirm category
          </Button>
          <Button
            onClick={() => {
              setIntent(undefined);
              setEpoch((v) => v + 1);
            }}
          >
            Cancel category
          </Button>
        </section>
      )}
      {result.data && (
        <section className="finance-card">
          <h2>Last confirmed receipt</h2>
          <p>
            {result.data.name} · {result.data.id} · Version{' '}
            {result.data.version} · {result.data.active ? 'Active' : 'Inactive'}
          </p>
        </section>
      )}
      {q.isError ? (
        <p role="alert">Active categories could not be loaded.</p>
      ) : (
        q.currentData && (
          <>
            <p>
              Only active categories are returned. There is no inactive category
              list, delete or history endpoint.
            </p>
            <section className="finance-card">
              <h2>Create category</h2>
              <CategoryForm
                key={`new-${epoch}`}
                blocked={locked || result.isLoading || q.isFetching || !!intent}
                prepare={(value) => {
                  setMessage('');
                  setIntent(value);
                }}
              />
            </section>
            {q.currentData.map((c) => (
              <section className="finance-card" key={c.id}>
                <h2>{c.name}</h2>
                <p>
                  {c.id} · Version {c.version}
                </p>
                <CategoryForm
                  key={`${c.id}-${c.version}-${epoch}`}
                  category={c}
                  blocked={
                    locked || result.isLoading || q.isFetching || !!intent
                  }
                  prepare={(value) => {
                    setMessage('');
                    setIntent(value);
                  }}
                />
              </section>
            ))}
          </>
        )
      )}
    </div>
  );
}
function CategoryForm({
  category,
  blocked,
  prepare,
}: {
  category?: z.infer<typeof categorySchema>;
  blocked: boolean;
  prepare: (intent: Intent) => void;
}) {
  const form = useForm<z.infer<typeof fields>>({
    resolver: zodResolver(fields),
    defaultValues: {
      name: category?.name ?? '',
      slug: category?.slug ?? '',
      active: true,
      ack: false,
    },
  });
  return (
    <form
      aria-label={
        category ? `Edit category ${category.name}` : 'Create category'
      }
      noValidate
      onSubmit={form.handleSubmit((v) =>
        prepare({
          id: category?.id,
          body: {
            name: v.name,
            slug: v.slug,
            ...(category
              ? { active: v.active, expectedVersion: category.version }
              : {}),
          },
        }),
      )}
    >
      <fieldset className="finance-fields" disabled={blocked}>
        <label>
          Category name
          <input {...form.register('name')} />
        </label>
        <label>
          Category slug
          <input {...form.register('slug')} />
        </label>
        {category && (
          <label className="finance-check">
            <input type="checkbox" {...form.register('active')} />
            Active category
          </label>
        )}
        <label className="finance-check">
          <input type="checkbox" {...form.register('ack')} />I reviewed category
          availability and affected products.
        </label>
        {Object.values(form.formState.errors).map((e, i) => (
          <p role="alert" key={i}>
            {e.message}
          </p>
        ))}
        <Button type="submit">Review category</Button>
      </fieldset>
    </form>
  );
}
