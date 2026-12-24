// One shortcut and one search field per route. The catalog owns its live filter.
import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useI18n } from '../i18n/context';

interface PortalSearchProps {
  tab: string;
  onSearch?: (query: string) => void;
}

export function PortalSearch({ tab, onSearch }: PortalSearchProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key !== '/' || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if ((event.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      if (tab === 'catalog') document.querySelector<HTMLInputElement>('#catalog-filter')?.focus();
      else if (field.current?.offsetWidth) field.current.focus();
      else setOpen(true);
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [tab]);

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  const dismiss = () => {
    setOpen(false);
    field.current?.blur();
    if (trigger.current?.offsetWidth) trigger.current.focus();
  };
  if (tab === 'catalog') return null;
  return (
    <>
      <button type="button" ref={trigger} className="portal-search-trigger sm:hidden" aria-expanded={open}
        aria-label={t.nav.search} onClick={() => setOpen(true)}>
        <Search size={19} aria-hidden="true" />
      </button>
      <form role="search" className="portal-search" data-open={open}
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); dismiss(); } }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
        onSubmit={event => {
          event.preventDefault();
          onSearch?.(field.current?.value.trim() ?? '');
          dismiss();
        }}>
        <label>
          <Search size={18} aria-hidden="true" />
          <input ref={field} type="search" placeholder={t.nav.search} aria-label={t.nav.search}
            aria-keyshortcuts="/" enterKeyHint="search" maxLength={200} />
          <kbd aria-hidden="true">/</kbd>
        </label>
        <button type="button" className="sm:hidden" aria-label={t.pages.close} onClick={dismiss}>
          <X size={20} aria-hidden="true" />
        </button>
      </form>
    </>
  );
}
