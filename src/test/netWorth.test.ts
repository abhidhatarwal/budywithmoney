import { describe, it, expect } from 'vitest';
import { buildNetWorthRows, computeNetWorth, type NetWorthItemRecord } from '@/lib/netWorth';
const source = [{ key: 'savings:SIP', label: 'SIP', kind: 'asset' as const, value: 1000 }];
const item: NetWorthItemRecord = { id: '1', source: 'app', item_key: 'savings:SIP', label: 'My fund', kind: 'liability', amount: 200, included: true, amount_override: true };
describe('Full net worth control', () => {
  it('allows category renaming, amount override and asset/liability editing', () => {
    const rows = buildNetWorthRows(source, [item]);
    expect(rows[0]).toMatchObject({ label: 'My fund', amount: 200, kind: 'liability' });
    expect(computeNetWorth(rows).net).toBe(-200);
  });
  it('removes excluded app categories from the total', () => {
    expect(computeNetWorth(buildNetWorthRows(source, [{ ...item, included: false }])).net).toBe(0);
  });
  it('restores automatic amounts when override is cleared', () => {
    expect(buildNetWorthRows(source, [{ ...item, amount_override: false }])[0].amount).toBe(1000);
  });
  it('removes deleted manual entries from the total', () => {
    const manual = { ...item, source: 'manual' as const, kind: 'asset' as const };
    expect(computeNetWorth(buildNetWorthRows([], [manual])).net).toBe(200);
    expect(computeNetWorth(buildNetWorthRows([], [])).net).toBe(0);
  });
});