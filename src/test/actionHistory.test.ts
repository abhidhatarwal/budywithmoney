import { describe, it, expect, vi, beforeEach } from 'vitest';

const dbRows: Record<string, Record<string, unknown>[]> = {
  transactions: [],
  incoming: [],
  outgoing: [],
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, id: string) => ({
          maybeSingle: async () => ({
            data: (dbRows[table] || []).find(r => r.id === id) ?? null,
            error: null,
          }),
        }),
      }),
      insert: async (row: Record<string, unknown>) => {
        (dbRows[table] ||= []).push({ ...row });
        return { error: null };
      },
      update: (patch: Record<string, unknown>) => ({
        eq: async (_col: string, id: string) => {
          const list = dbRows[table] || [];
          const idx = list.findIndex(r => r.id === id);
          if (idx >= 0) list[idx] = { ...list[idx], ...patch };
          return { error: null };
        },
      }),
      delete: () => ({
        eq: async (_col: string, id: string) => {
          dbRows[table] = (dbRows[table] || []).filter(r => r.id !== id);
          return { error: null };
        },
      }),
    }),
  },
}));

import { recordAction, undo, redo, clearHistoryForTests, describeOps } from '@/lib/actionHistory';

describe('actionHistory with linked balance adjustments', () => {
  beforeEach(() => {
    localStorage.clear();
    clearHistoryForTests();
    dbRows.transactions = [];
    dbRows.incoming = [{ id: 'inc-1', source: 'Bank', amount: 1000 }];
    dbRows.outgoing = [{ id: 'out-1', category: 'Credit Card', amount: 200 }];
  });

  it('reverses and reapplies transaction insert plus linked adjust ops on undo/redo', async () => {
    // Simulate completed add transaction (500) deducting from inc-1 and adding to out-1
    dbRows.transactions.push({ id: 'tx-1', category_name: 'Food', amount: 500 });
    dbRows.incoming[0].amount = 500;
    dbRows.outgoing[0].amount = 700;

    recordAction(
      'Added transaction · Food',
      [
        { kind: 'insert', table: 'transactions', row: { id: 'tx-1', category_name: 'Food', amount: 500 } },
        { kind: 'adjust', table: 'incoming', id: 'inc-1', delta: -500 },
        { kind: 'adjust', table: 'outgoing', id: 'out-1', delta: 500 },
      ],
      [
        { kind: 'adjust', table: 'outgoing', id: 'out-1', delta: -500 },
        { kind: 'adjust', table: 'incoming', id: 'inc-1', delta: 500 },
        { kind: 'delete', table: 'transactions', row: { id: 'tx-1' } },
      ],
    );

    const undoRes = await undo();
    expect(undoRes?.label).toBe('Added transaction · Food');
    expect(dbRows.transactions).toHaveLength(0);
    expect(dbRows.incoming[0].amount).toBe(1000);
    expect(dbRows.outgoing[0].amount).toBe(200);

    const redoRes = await redo();
    expect(redoRes?.label).toBe('Added transaction · Food');
    expect(dbRows.transactions).toHaveLength(1);
    expect(dbRows.incoming[0].amount).toBe(500);
    expect(dbRows.outgoing[0].amount).toBe(700);
  });

  it('describes compound ops including adjust ops cleanly', () => {
    const text = describeOps([
      { kind: 'delete', table: 'transactions', row: { id: 'tx-1', category_name: 'Food', amount: 500 } },
      { kind: 'adjust', table: 'incoming', id: 'inc-1', delta: 500 },
    ]);
    expect(text).toContain('removed 1 record');
    expect(text).toContain('adjusted 1 linked balance');
  });
});
