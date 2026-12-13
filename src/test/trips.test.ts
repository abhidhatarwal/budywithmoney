import { describe, it, expect } from 'vitest';
import { tripBalances, computeNet, type Trip } from '@/lib/trips';

describe('trip balance & settlement helpers', () => {
  const baseTrip: Trip = {
    id: 'trip-1',
    name: 'Goa',
    participants: ['Alice', 'Bob', 'Charlie'],
    expenses: [
      { id: 'e1', payer: 'Alice', amount: 300, date: '2026-08-01', note: 'Hotel', mode: 'equal' },
      { id: 'e2', payer: 'Bob', amount: 150, date: '2026-08-02', note: 'Dinner', mode: 'custom', shares: { Alice: 50, Bob: 50, Charlie: 50 } },
    ],
    createdAt: '2026-08-01T00:00:00Z',
  };

  it('computes net balances across equal and custom splits', () => {
    const bal = tripBalances(baseTrip);
    expect(bal.Alice).toBeCloseTo(150);
    expect(bal.Bob).toBeCloseTo(0);
    expect(bal.Charlie).toBeCloseTo(-150);
  });

  it('simplifies settlements and filters settled pairs', () => {
    expect(computeNet(baseTrip)).toEqual([{ from: 'Charlie', to: 'Alice', amount: 150 }]);
    const settledTrip: Trip = { ...baseTrip, settledPairs: ['Charlie>Alice'] };
    expect(computeNet(settledTrip)).toEqual([]);
  });
});
