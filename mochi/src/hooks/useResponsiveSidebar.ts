// Responsive portal sidebar state: a persistent rail on desktop, a closed
// slide-over drawer on phones. Extracted from App.tsx so the shell stays under
// the 300-line ceiling and Sidebar can reuse the same breakpoint query.

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

export const MOBILE_NAV_QUERY = '(max-width: 767px)';

export function isMobileNavViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(MOBILE_NAV_QUERY).matches;
}

export function useResponsiveSidebar(): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [isOpen, setIsOpen] = useState<boolean>(() => !isMobileNavViewport());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(MOBILE_NAV_QUERY);
    const sync = (matches: boolean) => setIsOpen(!matches);
    sync(mq.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return [isOpen, setIsOpen];
}
