// Shared outside-dismiss and arrow/Home/End/Escape keyboard navigation for Studio popup menus.
import { useEffect, type RefObject } from 'react';

export function useMenuNavigation(rootRef: RefObject<HTMLDivElement | null>, onClose: () => void): void {
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !rootRef.current) return;
      const items = [...rootRef.current.querySelectorAll('button')]
        .filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true');
      if (items.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : idx < 0
            ? (event.key === 'ArrowUp' ? items.length - 1 : 0)
            : (idx + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      items[next]?.focus({ preventScroll: true });
    };
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [rootRef, onClose]);
}
