// Error copy for the Outfit Studio: local validation and server content-scan
// refusals both resolve to this page's own translated strings.

import { clothingScanErrorCode } from '../api/clothing';
import { ClothingImageValidationError } from '../engine/avatar/clothingGuide';
import type { ClothingTranslations } from '../i18n/clothingTypes';

export const SCAN_COPY: Record<string, keyof ClothingTranslations> = {
  'png-unsupported': 'scanUnsupported',
  'png-trailing': 'scanTrailing',
  'png-text': 'scanMetadata',
  'empty-artwork': 'scanEmpty',
  'blocked-artwork': 'scanBlocked',
  'decode-failed': 'errorDecode',
  'not-png': 'errorNotPng'
};

export function describeOutfitError(err: unknown, copy: ClothingTranslations): string {
  if (err instanceof ClothingImageValidationError) {
    const messages: Record<string, string> = {
      'not-png': copy.errorNotPng,
      'not-square': copy.errorNotSquare,
      'too-large': copy.errorTooLarge,
      'decode-failed': copy.errorDecode
    };
    return messages[err.code] ?? copy.errorDecode;
  }
  const scanCode = clothingScanErrorCode(err);
  if (scanCode && SCAN_COPY[scanCode]) return copy[SCAN_COPY[scanCode]];
  return err instanceof Error ? err.message : String(err);
}
