// Shared validation and page-table helpers for the DataStore Lua bindings.

import { LuaRuntimeError, LuaTable, nativeFn, type LuaValue } from './luaValues';

const PART_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;
const PART_RULE = 'use 1-64 letters, digits, _ . : -';

export function assertStoreName(value: LuaValue | undefined, label: string): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!PART_PATTERN.test(name)) throw new LuaRuntimeError(`Invalid ${label}: ${PART_RULE}`);
  return name;
}

export function assertScope(value: LuaValue | undefined): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || !PART_PATTERN.test(value.trim())) {
    throw new LuaRuntimeError(`Invalid DataStore scope: ${PART_RULE}`);
  }
  return value.trim();
}

export function assertKey(value: LuaValue | undefined): string {
  const key = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  if (!PART_PATTERN.test(key)) throw new LuaRuntimeError(`Invalid DataStore key: ${PART_RULE}`);
  return key;
}

export function stripSelf(self: LuaTable, args: LuaValue[]): LuaValue[] {
  return args[0] === self ? args.slice(1) : args;
}

export function clampPageSize(value: LuaValue | undefined, fallback = 25): number {
  const size = Math.trunc(Number(value ?? fallback));
  if (!Number.isFinite(size) || size <= 0) return fallback;
  return Math.max(1, Math.min(100, size));
}

/**
 * Paginated DataStore table: numeric entries work with `#page` and indexed loops,
 * while `GetCurrentPage`, `IsFinished` and `AdvanceToNextPageAsync` match the
 * real API so ported scripts keep working.
 */
export function buildPage(entries: unknown[], label: string): LuaTable {
  const page = new LuaTable();
  entries.forEach((entry, index) => page.set(index + 1, LuaTable.fromJS(entry)));
  page.set('IsFinished', true);
  page.set('GetCurrentPage', nativeFn(`${label}.GetCurrentPage`, () => LuaTable.fromJS(entries)));
  page.set('AdvanceToNextPageAsync', nativeFn(`${label}.AdvanceToNextPageAsync`, () => page));
  return page;
}
