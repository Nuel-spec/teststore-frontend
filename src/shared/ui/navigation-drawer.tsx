import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from './icon';

export function NavigationDrawer({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const openedPath = useRef(pathname);
  const id = useId();

  useEffect(() => {
    if (dialogRef.current?.open) dialogRef.current.close();
  }, [pathname]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const media = window.matchMedia('(min-width: 901px)');
    const onResize = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      media.removeEventListener('change', onResize);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        className="icon-button mobile-menu-trigger"
        aria-label={`Open ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          openedPath.current = pathname;
          setOpen(true);
        }}
      >
        <Icon name="menu" />
      </button>
      <dialog
        id={id}
        ref={dialogRef}
        className="navigation-drawer"
        aria-labelledby={`${id}-title`}
        onCancel={() => setOpen(false)}
        onClose={() => {
          setOpen(false);
          if (
            openedPath.current === pathname &&
            !window.matchMedia('(min-width: 901px)').matches
          ) {
            triggerRef.current?.focus();
          } else {
            document.getElementById('main-content')?.focus();
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const links = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex="0"]',
            ),
          ).filter((element) => element.getClientRects().length > 0);
          const first = links[0];
          const last = links.at(-1);
          if (event.shiftKey && document.activeElement === first && last) {
            event.preventDefault();
            last.focus();
          } else if (
            !event.shiftKey &&
            document.activeElement === last &&
            first
          ) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="drawer-content">
          <div className="drawer-heading">
            <h2 id={`${id}-title`}>{label}</h2>
            <button
              autoFocus
              className="icon-button"
              aria-label={`Close ${label}`}
              onClick={() => setOpen(false)}
            >
              <Icon name="close" />
            </button>
          </div>
          <div
            onClick={(event) => {
              if (!(event.target instanceof Element)) return;
              const link = event.target.closest('a');
              if (link && new URL(link.href).pathname === pathname)
                setOpen(false);
            }}
          >
            {children}
          </div>
        </div>
      </dialog>
    </>
  );
}
