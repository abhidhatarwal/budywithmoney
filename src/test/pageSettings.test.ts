import { describe, expect, it } from 'vitest';
import {
  buildFinancialContext,
  calculateDashboardTotals,
  DEFAULT_PAGE_SETTINGS,
  getStatsGridLayout,
  hasAnyEnabledPage,
  normalizePageSettings,
  pageForPath,
  visibleBottomTabs,
  visibleNavTabs,
} from '@/lib/pageSettings';

describe('page visibility settings', () => {
  it('defaults all five data pages to enabled', () => {
    expect(Object.values(DEFAULT_PAGE_SETTINGS)).toEqual([true, true, true, true, true]);
  });

  it('includes all enabled pages in the bottom navigation and removes disabled ones', () => {
    expect(visibleBottomTabs(DEFAULT_PAGE_SETTINGS)).toEqual([
      'budget',
      'transactions',
      'savings',
      'incoming',
      'outgoing',
    ]);
    expect(visibleBottomTabs(normalizePageSettings({ budget: false, savings: false }))).toEqual([
      'transactions',
      'incoming',
      'outgoing',
    ]);
    expect(visibleBottomTabs(normalizePageSettings({
      budget: false,
      transactions: false,
      savings: false,
      incoming: false,
      outgoing: false,
    }))).toEqual([]);
  });

  it('hides Financial Health when budget and transactions are disabled and uses incoming/outgoing balances', () => {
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
      showFinancialHealth: false,
    });

    expect(calculateDashboardTotals(DEFAULT_PAGE_SETTINGS, {
      incoming: 10000,
      outgoing: 2000,
      planned: 3000,
      spent: 1000,
    }).showFinancialHealth).toBe(true);
  });

  it('hides Financial Health when only budget is disabled (no monthly budget)', () => {
    const noBudget = normalizePageSettings({ budget: false, transactions: true, savings: true });
    expect(calculateDashboardTotals(noBudget, {
      incoming: 10000,
      outgoing: 2000,
      planned: 3000,
      spent: 1000,
    }).showFinancialHealth).toBe(false);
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

  it('omits salary, budget, and disabled modules from AI financial context', () => {
    const noBudgetOrTx = normalizePageSettings({
      budget: false,
      transactions: false,
      savings: true,
      incoming: true,
      outgoing: true,
    });
    const ctx = buildFinancialContext({
      enabled: noBudgetOrTx,
      formatAmount: (n) => `₹${n}`,
      totalIncoming: 10000,
      totalOutgoing: 2000,
      remainingBalance: 8000,
      totalPlanned: 3000,
      totalActual: 1000,
      totalVariance: 2000,
      totalSavings: 1500,
      emergencyFund: 5000,
      savingsRate: 50,
      borrowedTotal: 200,
      lendedTotal: 300,
      useCycle: true,
      salaryDate: 7,
      totalCycleDays: 30,
      daysElapsed: 10,
      daysRemaining: 20,
      dailySafeSpend: 400,
      budgetStatusLines: 'Food: ₹1000/₹3000',
      goodSpendingTotal: 500,
      goodSpendingList: 'Rent: ₹500',
      discretionarySpending: 500,
      incomeRatio: 5,
      recentTxSummary: 'Food ₹1000',
      categoryBreakdown: 'Food: ₹1000',
      badgesSummary: 'none',
    });

    expect(ctx).not.toMatch(/salary/i);
    expect(ctx).not.toContain('Budget Planned');
    expect(ctx).not.toContain('Budget Spent');
    expect(ctx).not.toContain('BUDGET STATUS');
    expect(ctx).not.toContain('Savings Rate');
    expect(ctx).not.toContain('Recent transactions');
    expect(ctx).toContain('Income: ₹10000');
    expect(ctx).toContain('Total Savings: ₹1500');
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
    expect(pageForPath('/')).toBeNull();
  });

  it('includes Dashboard button in bottom nav only when dashboard nav toggle is enabled', () => {
    expect(visibleNavTabs(DEFAULT_PAGE_SETTINGS, false)).toEqual([
      'budget', 'transactions', 'savings', 'incoming', 'outgoing',
    ]);
    expect(visibleNavTabs(DEFAULT_PAGE_SETTINGS, true)).toEqual([
      'dashboard', 'budget', 'transactions', 'savings', 'incoming', 'outgoing',
    ]);
    const none = normalizePageSettings({
      budget: false, transactions: false, savings: false, incoming: false, outgoing: false,
    });
    expect(visibleNavTabs(none, true)).toEqual(['dashboard']);
  });
});
