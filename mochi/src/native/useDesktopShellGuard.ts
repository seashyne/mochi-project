// Native desktop app feel guard: suppresses browser-only chrome behaviors
// (context menu on non-editable UI, accidental F5/Ctrl+R page reloads, Ctrl+P print)
// and flags the document root so custom native scrollbars & overscroll lock engage.

import { useEffect } from 'react';
import { isTauri } from './tauriBridge';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('.cm-editor, [contenteditable="true"]'));
}

export function useDesktopShellGuard(): boolean {
  const native = isTauri();

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return undefined;
    if (!native) return undefined;

    document.documentElement.dataset.nativeApp = 'true';

    const handleContextMenu = (event: MouseEvent) => {
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      // Block accidental browser reload or print shortcuts inside the desktop shell
      if (event.key === 'F5' || (mod && (key === 'r' || key === 'p'))) {
        event.preventDefault();
      }
    };

    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      delete document.documentElement.dataset.nativeApp;
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [native]);

  return native;
}
