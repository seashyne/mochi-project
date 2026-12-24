// Platform footer: policy link row, language heading, and the attribution line.

import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { LegalPageKind } from './legal/LegalPage';
import { MOCHI_VERSIONS } from '../config/version';

export interface FooterProps {
  onNavigateLegal?: (kind: LegalPageKind) => void;
}

const LINK_GROUPS: { kind: LegalPageKind; labelKey: keyof ReturnType<typeof useI18n>['t']['legal'] }[] = [
  { kind: 'about', labelKey: 'footerAboutUs' },
  { kind: 'jobs', labelKey: 'footerJobs' },
  { kind: 'newsroom', labelKey: 'footerNewsroom' },
  { kind: 'parents', labelKey: 'footerParents' },
  { kind: 'gift-cards', labelKey: 'footerGiftCards' },
  { kind: 'help', labelKey: 'footerHelp' },
  { kind: 'terms', labelKey: 'footerTerms' },
  { kind: 'accessibility', labelKey: 'footerAccessibility' },
  { kind: 'privacy', labelKey: 'footerPrivacy' },
  { kind: 'privacy-choices', labelKey: 'footerPrivacyChoices' },
  { kind: 'sitemap', labelKey: 'footerSitemap' }
];

export const Footer: React.FC<FooterProps> = ({ onNavigateLegal }) => {
  const { t, lang, setLang } = useI18n();
  const L = t.legal;

  return (
    <footer className="mochi-theme-footer border-t backdrop-blur-md px-6 py-8 text-xs transition-colors">
      <div className="max-w-7xl mx-auto">
        <nav
          aria-label={L.footerChooseLanguage}
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] font-medium"
        >
          {LINK_GROUPS.map((group) => (
            <button
              key={group.kind}
              type="button"
              onClick={() => onNavigateLegal?.(group.kind)}
              className="text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] transition-colors underline-offset-4 hover:underline"
            >
              {L[group.labelKey]}
            </button>
          ))}
        </nav>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[color:var(--mochi-border)] pt-6">
          <div className="flex items-center gap-2.5">
            <Globe className="h-3.5 w-3.5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
            <span className="font-semibold text-[color:var(--mochi-text)]">{L.footerLanguageHeading}</span>
            <select
              value={lang}
              onChange={(event) => setLang(event.target.value as typeof lang)}
              aria-label={L.footerChooseLanguage}
              className="rounded-lg border border-[color:var(--mochi-border-light)] bg-[var(--mochi-card)] px-2.5 py-1 text-[12px] font-medium text-[color:var(--mochi-text)] focus:border-[color:var(--mochi-blue)] focus:outline-none transition-colors"
            >
              {SUPPORTED_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-[color:var(--mochi-text-muted)]">
            <span className="mochi-wordmark text-sm text-[color:var(--mochi-text)]">TONNAM BETA</span>
            <span aria-hidden="true">·</span>
            <span>{t.footer.tagline}</span>
            <span aria-hidden="true">·</span>
            <span>{t.footer.copyright}</span>
            <span>{L.footerRights}</span>
            <a
              href="/credits"
              className="underline decoration-dotted underline-offset-2 hover:text-[color:var(--mochi-text)] transition-colors"
            >
              {t.pages.creditsTitle}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/download"
              className="underline decoration-dotted underline-offset-2 hover:text-[color:var(--mochi-text)] transition-colors"
            >
              {t.pages.downloadTitle}
            </a>
            <span aria-hidden="true">·</span>
            <span className="font-mono">v{MOCHI_VERSIONS.web.version} ({MOCHI_VERSIONS.web.semver})</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
