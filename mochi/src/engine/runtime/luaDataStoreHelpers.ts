// Validation helpers shared by the local DataStore emulation modules.

const PART_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;
const PART_RULE = 'use 1-64 letters, digits, _ . : -';

export function assertDataStoreName(value: unknown, label: string): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!PART_PATTERN.test(name)) throw new Error(`Invalid ${label}: ${PART_RULE}`);
  return name;
}

export function assertDataStoreScope(value: unknown): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || !PART_PATTERN.test(value.trim())) {
    throw new Error(`Invalid DataStore scope: ${PART_RULE}`);
  }
  return value.trim();
}

export function assertDataStoreKey(value: unknown): string {
  const key = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  if (!PART_PATTERN.test(key)) throw new Error(`Invalid DataStore key: ${PART_RULE}`);
  return key;
}

export function clampDataStorePageSize(value: unknown, fallback = 25): number {
  const size = Math.trunc(Number(value ?? fallback));
  if (!Number.isFinite(size) || size <= 0) return fallback;
  return Math.max(1, Math.min(100, size));
}
