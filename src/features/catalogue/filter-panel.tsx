import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export function CatalogueFilterPanel({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(
    () =>
      typeof window.matchMedia !== 'function' ||
      window.matchMedia('(min-width: 761px)').matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(min-width: 761px)');
    const update = () => setOpen(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return (
    <details
      className="catalogue-filter-panel"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Filters</summary>
      <div>{children}</div>
    </details>
  );
}
