// Regression test ensuring getOrCreateWallet stores created_at and idempotency_key in the right columns.

import { describe, expect, it } from 'vitest';
import { getOrCreateWallet } from '../src/services/walletDb';

describe('walletDb welcome ledger binding order', () => {
  it('binds an ISO timestamp to created_at and welcome:<userId> to idempotency_key', async () => {
    const captured: Array<{ sql: string; args: unknown[] }> = [];
    const mockDb = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            captured.push({ sql, args });
            return {
              async first() {
                if (sql.includes('SELECT coins FROM users')) return { coins: 100 };
                return null;
              },
              async run() {
                return { success: true, meta: { changes: 1 } };
              }
            };
          }
        };
      }
    } as unknown as D1Database;

    await getOrCreateWallet(mockDb, 'usr_bind_check');

    const ledgerInsert = captured.find((c) => c.sql.includes('INSERT OR IGNORE INTO coin_ledger'));
    expect(ledgerInsert).toBeDefined();
    // Columns: id(0), user_id(1), delta(2), balance_after(3), reason(4), ref_id(5), created_at(6),
    //          bucket='promo' (literal), entry_type='promo_grant' (literal), idempotency_key(7)
    expect(String(ledgerInsert!.args[6])).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(ledgerInsert!.args[7]).toBe('welcome:usr_bind_check');
  });
});
