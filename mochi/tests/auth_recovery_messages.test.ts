// Recovery errors stay human-readable: no provider, SQL or stack details.

import { describe, it, expect } from 'vitest';
import {
  friendlyRecoveryError,
  safeAuthMessage
} from '../src/api/authRecoveryMessages';

const copy = { invalidCode: 'Invalid code', retryLater: 'Please wait', generic: 'Try again' };

describe('auth recovery copy', () => {
  it('maps known statuses to short friendly messages', () => {
    expect(friendlyRecoveryError({ status: 429 }, copy)).toBe('Please wait');
    expect(friendlyRecoveryError({ status: 400 }, copy)).toBe('Invalid code');
    expect(friendlyRecoveryError({ status: 500 }, copy)).toBe('Try again');
    expect(friendlyRecoveryError(new Error('D1_ERROR: SQLITE_BUSY'), copy)).toBe('Try again');
  });

  it('keeps short human messages but hides technical ones', () => {
    expect(safeAuthMessage(new Error('Username is already taken'), 'Try again'))
      .toBe('Username is already taken');
    expect(safeAuthMessage(new Error('Password reset request failed: D1_ERROR'), 'Try again'))
      .toBe('Try again');
    expect(safeAuthMessage(new Error('fetch failed'), 'Try again')).toBe('Try again');
    expect(safeAuthMessage(undefined, 'Try again')).toBe('Try again');
  });
});
