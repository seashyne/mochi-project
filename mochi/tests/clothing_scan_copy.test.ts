// Outfit Studio surfaces the server content-scan verdicts in the creator's language.

import { describe, it, expect } from 'vitest';
import { clothingScanErrorCode } from '../src/api/clothing';
import { ApiClientError } from '../src/api/client';
import { enClothing } from '../src/i18n/locales/enClothing';
import { thClothing } from '../src/i18n/locales/thClothing';
import { jaClothing } from '../src/i18n/locales/jaClothing';
import { zhClothing } from '../src/i18n/locales/zhClothing';
import { idClothing } from '../src/i18n/locales/idClothing';

const LOCALES = { en: enClothing, th: thClothing, ja: jaClothing, zh: zhClothing, id: idClothing };
const SCAN_KEYS = ['scanUnsupported', 'scanTrailing', 'scanMetadata', 'scanEmpty', 'scanBlocked', 'scanHeld'] as const;

describe('clothing scan error codes', () => {
  it('reads the stable code out of an API error body', () => {
    const err = new ApiClientError('Artwork refused', 400, { error: 'Artwork refused', code: 'empty-artwork' });
    expect(clothingScanErrorCode(err)).toBe('empty-artwork');
    expect(clothingScanErrorCode(new Error('network'))).toBeNull();
    expect(clothingScanErrorCode(null)).toBeNull();
    expect(clothingScanErrorCode(new ApiClientError('x', 400, { code: 7 }))).toBeNull();
  });

  it('has scan copy in all five languages, each in its own language', () => {
    for (const [lang, copy] of Object.entries(LOCALES)) {
      for (const key of SCAN_KEYS) {
        expect(copy[key], `${lang}.${key}`).toBeTruthy();
      }
    }
    for (const key of SCAN_KEYS) {
      const values = new Set(Object.values(LOCALES).map((copy) => copy[key]));
      expect(values.size, key).toBe(5);
    }
  });
});
