import React from 'react';

type IconProps = Pick<React.SVGProps<SVGSVGElement>, 'className' | 'children'>;

function LibraryIcon({ className, children }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
      {children}
    </svg>
  );
}

export const IconModels = ({ className }: IconProps) => (
  <LibraryIcon className={className}>
    <path d="M2 8.2 9 4l7 4.2v8L9 20.4l-7-4.2Z" fill="currentColor" fillOpacity=".16" />
    <path d="M2 8.2 9 12.4l7-4.2M9 12.4v8" />
    <circle cx="16.7" cy="15.8" r="5.3" fill="rgb(var(--studio-surface-rgb))" />
    <circle cx="16.7" cy="15.8" r="4.6" fill="currentColor" fillOpacity=".35" stroke="none" />
    <path d="M14.5 15.3q.3-1.3 1.7-1.7" />
  </LibraryIcon>
);

export const IconLandscape = ({ className }: IconProps) => (
  <LibraryIcon className={className}>
    <path d="m1.5 16 7.6-12 5.1 8 2.7-4.2L22.5 16 12 21Z" fill="currentColor" fillOpacity=".21"/>
    <path d="m5.7 9.5 2.1 1.7 2.4-1.9 2.6 1M14.2 12l-2.4 3.5"/>
    <circle cx="18" cy="4" r="1.6" fill="currentColor" stroke="none"/>
  </LibraryIcon>
);

export const IconSwatches = ({ className }: IconProps) => (
  <LibraryIcon className={className}>
    <path d="M6 21h15v-6h-5" fill="currentColor" fillOpacity=".1" />
    <path d="M8 20 20 8l-4-4-7 7" fill="currentColor" fillOpacity=".25" />
    <path d="M3 18V3h6v15a3 3 0 0 1-6 0Z" fill="currentColor" fillOpacity=".46" />
    <path d="M3 8h6M3 13h6M12 8l4 4" />
    <circle cx="6" cy="17.5" r="1" fill="currentColor" stroke="none" />
  </LibraryIcon>
);
