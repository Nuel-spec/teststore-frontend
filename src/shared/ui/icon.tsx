import type { SVGProps } from 'react';

const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  box: 'm12 3 9 5-9 5-9-5 9-5z M3 8v9l9 5 9-5V8 M12 13v9 M7.5 5.5l9 5',
  orders: 'M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4',
  people:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
  truck:
    'M1 4h13v13H1z M14 9h4l4 4v4h-8 M5 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  wallet: 'M3 5h17v15H3z M3 5V3h14 M15 10h7v5h-7z M18 12.5h1',
  chart: 'M3 3v18h18 M7 16v-5 M12 16V7 M17 16V4',
  settings: 'M4 7h16 M4 17h16 M8 4v6 M16 14v6',
  support:
    'M4 13v-2a8 8 0 0 1 16 0v2 M4 12H2v6h4v-6H4 M20 12h2v6h-4v-6h2 M20 18v3h-8',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  chevron: 'm9 5 7 7-7 7',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  close: 'm6 6 12 12 M6 18 18 6',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  bag: 'M4 7h16l1 14H3L4 7z M8 8V6a4 4 0 0 1 8 0v2',
  return: 'M4 9h10a7 7 0 0 1 0 14 M4 9l5-5 M4 9l5 5',
  check: 'm5 12 4 4L19 6',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v6 M12 7v1',
} as const;

export type IconName = keyof typeof paths;

export function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
