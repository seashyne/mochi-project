// Accessible Multi-Language Switcher using semantic --mochi-* tokens, native names,
// keyboard navigation (ArrowUp/ArrowDown/Home/End/Escape), and trigger focus restoration.

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { SUPPORTED_LANGUAGES, type Language } from '../i18n/types';

export const LanguageSwitcher: React.FC = () => {
  const { lang, setLang, t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;
    const onOutside = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const currentMeta = SUPPORTED_LANGUAGES.find((item) => item.code === lang) || SUPPORTED_LANGUAGES[0];

  const focusItem = (idx: number) => {
    const count = SUPPORTED_LANGUAGES.length;
    const wrapped = ((idx % count) + count) % count;
    itemRefs.current[wrapped]?.focus();
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      const startIdx = SUPPORTED_LANGUAGES.findIndex((item) => item.code === lang);
      window.setTimeout(() => focusItem(event.key === 'ArrowDown' ? Math.max(0, startIdx) : SUPPORTED_LANGUAGES.length - 1), 0);
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusItem(idx + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusItem(idx - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusItem(SUPPORTED_LANGUAGES.length - 1);
    }
  };

  const handleSelect = (code: Language) => {
    setLang(code);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        title={t.nav.language}
        className={`h-9 inline-flex items-center gap-x-1.5 px-3 rounded-xl border text-xs font-semibold transition-mochi-ui duration-fast ease-mochi-out ${
          isOpen
            ? 'bg-[var(--mochi-card)] border-[color:var(--mochi-blue)] text-[color:var(--mochi-text)]'
            : 'bg-[var(--mochi-surface)] border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] hover:border-[color:var(--mochi-border-light)]'
        }`}
      >
        <Globe className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline max-w-[92px] truncate">{currentMeta.label}</span>
        <span className="sm:hidden uppercase text-[11px] font-mono tracking-wider">{currentMeta.shortCode}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[color:var(--mochi-text-muted)] transition-mochi-ui duration-fast ease-mochi-out ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label={t.legal.footerChooseLanguage}
          className="mochi-modal-pop absolute end-0 top-full mt-2 w-60 rounded-2xl bg-[var(--mochi-elevated,var(--mochi-card))] border border-[color:var(--mochi-border-light)] shadow-2xl p-1.5 z-50 flex flex-col max-h-[70vh] overflow-hidden"
        >
          <div className="px-2.5 pt-1.5 pb-2 border-b border-[color:var(--mochi-border)] shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
              {t.legal.footerLanguageHeading}
            </p>
            <p className="text-[11px] text-[color:var(--mochi-text-sub)]">{t.legal.footerChooseLanguage}</p>
          </div>
          <div className="overflow-y-auto pt-1 space-y-0.5">
            {SUPPORTED_LANGUAGES.map((item, idx) => {
              const isSelected = item.code === lang;
              return (
                <button
                  key={item.code}
                  ref={(el) => { itemRefs.current[idx] = el; }}
                  role="menuitemradio"
                  aria-checked={isSelected}
                  type="button"
                  onClick={() => handleSelect(item.code)}
                  onKeyDown={(e) => handleMenuKeyDown(e, idx)}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-mochi-ui duration-fast ease-mochi-out text-start ${
                    isSelected
                      ? 'bg-[color-mix(in_oklab,var(--mochi-blue)_16%,transparent)] text-[color:var(--mochi-text)] font-bold'
                      : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-surface)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg text-[10px] font-mono font-bold inline-flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-[var(--mochi-blue)] text-[color:var(--mochi-on-accent)] border-transparent'
                          : 'bg-[var(--mochi-bg)] text-[color:var(--mochi-text-muted)] border-[color:var(--mochi-border)]'
                      }`}
                    >
                      {item.shortCode}
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="leading-tight truncate">{item.label}</span>
                      <span className="text-[10px] text-[color:var(--mochi-text-muted)] font-normal truncate">
                        {item.englishLabel}
                      </span>
                    </span>
                  </span>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default LanguageSwitcher;
