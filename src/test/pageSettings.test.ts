import { describe, expect, it } from 'vitest';
import {
  calculateDashboardTotals,
  DEFAULT_PAGE_SETTINGS,
  getStatsGridLayout,
  hasAnyEnabledPage,
  normalizePageSettings,
  pageForPath,
  visibleBottomTabs,
} from '@/lib/pageSettings';

describe('page visibility settings', () => {
  it('defaults all five data pages to enabled', () => {
    expect(Object.values(DEFAULT_PAGE_SETTINGS)).toEqual([true, true, true, true, true]);
  });

  it('keeps only Save, In, and Out in the bottom navigation and filters disabled tabs', () => {
    expect(visibleBottomTabs(DEFAULT_PAGE_SETTINGS)).toEqual(['savings', 'incoming', 'outgoing']);
    expect(visibleBottomTabs(normalizePageSettings({ savings: false }))).toEqual(['incoming', 'outgoing']);
    expect(visibleBottomTabs(normalizePageSettings({ savings: false, incoming: false, outgoing: false }))).toEqual([]);
  });

  it('uses only incoming and outgoing balances when Budget and Transactions are disabled', () => {
    const enabled = normalizePageSettings({ budget: false, transactions: false });
    const result = calculateDashboardTotals(enabled, {
      incoming: 10000,
      outgoing: 2000,
      planned: 3000,
      spent: 1000,
    });

    expect(result).toMatchObject({
      incoming: 10000,
      outgoing: 2000,
      planned: 0,
      spent: 0,
      remaining: 8000,
      budgetRemaining: null,
      moneyToSpend: 8000,
      showPlanned: false,
      showSpent: false,
      showBudgetRemaining: false,
      showRemaining: false,
      showMoneyToSpend: true,
      showFinancialHealth: true,
    });
  });

  it('hides Money You Can Spend and Financial Health when their controlling pages are disabled', () => {
    const onlyTransactions = normalizePageSettings({
      budget: false,
      incoming: false,
      outgoing: false,
      savings: false,
      transactions: true,
    });
    const result = calculateDashboardTotals(onlyTransactions, {
      incoming: 10000,
      outgoing: 2000,
      planned: 3000,
      spent: 1000,
    });

    expect(result.showMoneyToSpend).toBe(false);
    expect(result.showFinancialHealth).toBe(false);
    expect(result.incoming).toBe(0);
    expect(result.outgoing).toBe(0);
    expect(result.planned).toBe(0);
    expect(result.spent).toBe(0);
    expect(hasAnyEnabledPage(onlyTransactions)).toBe(true);
    expect(hasAnyEnabledPage(normalizePageSettings({
      budget: false,
      transactions: false,
      savings: false,
      incoming: false,
      outgoing: false,
    }))).toBe(false);
  });

  it('rearranges KPI grid columns cleanly for 1..5 visible cards', () => {
    expect(getStatsGridLayout(1).gridClass).toBe('grid-cols-1');
    expect(getStatsGridLayout(2).gridClass).toBe('grid-cols-2');
    expect(getStatsGridLayout(3).itemClass(2)).toBe('col-span-2 sm:col-span-1');
    expect(getStatsGridLayout(4).gridClass).toBe('grid-cols-2');
    const five = getStatsGridLayout(5);
    expect(five.gridClass).toBe('grid-cols-2 sm:grid-cols-6');
    expect(five.itemClass(0)).toBe('col-span-1 sm:col-span-2');
    expect(five.itemClass(3)).toBe('col-span-1 sm:col-span-3');
    expect(five.itemClass(4)).toBe('col-span-2 sm:col-span-3');
  });

  it('maps nested pages to their controlling data page', () => {
    expect(pageForPath('/transactions/inbox')).toBe('transactions');
    expect(pageForPath('/incoming/ledger/123')).toBe('incoming');
    expect(pageForPath('/net-worth')).toBe('savings');
  });
});
