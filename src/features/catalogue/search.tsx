import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import './catalogue.css';

const schema = z.object({
  search: z.string().trim().max(100, 'Search must be at most 100 characters.'),
});
export function CatalogueSearch() {
  const [params] = useSearchParams();
  const search = params.get('search') ?? '';
  return <SearchForm key={search} initialSearch={search} />;
}

function SearchForm({ initialSearch }: { initialSearch: string }) {
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { search: initialSearch },
  });
  return (
    <form
      className="catalogue-search"
      role="search"
      aria-label="Product search"
      onSubmit={form.handleSubmit(({ search }) => {
        navigate(
          `/shop${search ? `?search=${encodeURIComponent(search)}` : ''}`,
        );
      })}
      noValidate
    >
      <label className="visually-hidden" htmlFor="catalogue-search">
        Search product names
      </label>
      <input
        id="catalogue-search"
        placeholder="Search product names"
        {...form.register('search')}
        aria-invalid={Boolean(form.formState.errors.search)}
        aria-describedby={
          form.formState.errors.search ? 'catalogue-search-error' : undefined
        }
      />
      <Button type="submit">Search</Button>
      {form.formState.errors.search && (
        <span id="catalogue-search-error" role="alert">
          {form.formState.errors.search.message}
        </span>
      )}
    </form>
  );
}
