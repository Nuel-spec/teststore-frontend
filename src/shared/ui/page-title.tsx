import { useEffect } from 'react';

export function PageTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = `${title} | TestStore`;
  }, [title]);
  return null;
}
