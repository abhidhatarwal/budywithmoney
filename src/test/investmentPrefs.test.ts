import { describe, it, expect } from 'vitest';
import {
  EMPTY_INVESTMENT_PREFS,
  filterTrendSavings,
  filterVisibleSavings,
  isCategoryHidden,
  isCategoryInTrend,
  isDefaultTrendExcluded,
  normalizeInvestmentPrefs,
  setCategoryHidden,
  setCategoryInTrend,
} from '@/lib/investmentPrefs';

const SAMPLE_ROWS = [
  { id: '1', type: 'SIP', amount_invested: 10000 },
  { id: '2', type: 'Stocks', amount_invested: 20000 },
  { id: '3', type: 'Emergency Fund', amount_invested: 15000 },
  { id: '4', type: 'Lended Loan', amount_invested: 5000 },
];

describe('investmentPrefs', () => {
  it('excludes Emergency Fund and Lended Loan from monthly trend by default while keeping them in totals', () => {
    expect(isDefaultTrendExcluded('Emergency Fund')).toBe(true);
    expect(isDefaultTrendExcluded('Lended Loan')).toBe(true);
    expect(isDefaultTrendExcluded('lended loans')).toBe(true);
    expect(isDefaultTrendExcluded('Lended')).toBe(true);
    expect(isDefaultTrendExcluded('SIP')).toBe(false);

    const visible = filterVisibleSavings(SAMPLE_ROWS, EMPTY_INVESTMENT_PREFS);
    expect(visible.map(r => r.type)).toEqual(['SIP', 'Stocks', 'Emergency Fund', 'Lended Loan']);

    const trend = filterTrendSavings(SAMPLE_ROWS, EMPTY_INVESTMENT_PREFS);
    expect(trend.map(r => r.type)).toEqual(['SIP', 'Stocks']);
  });

  it('excludes hidden categories from all visible and trend calculations', () => {
    const state = setCategoryHidden(EMPTY_INVESTMENT_PREFS, 'Stocks', true);
    expect(isCategoryHidden(state, 'Stocks')).toBe(true);
    expect(isCategoryInTrend(state, 'Stocks')).toBe(false);

    expect(filterVisibleSavings(SAMPLE_ROWS, state).map(r => r.type)).toEqual([
      'SIP',
      'Emergency Fund',
      'Lended Loan',
    ]);
    expect(filterTrendSavings(SAMPLE_ROWS, state).map(r => r.type)).toEqual(['SIP']);

    const restored = setCategoryHidden(state, 'Stocks', false);
    expect(filterVisibleSavings(SAMPLE_ROWS, restored)).toHaveLength(4);
    expect(filterTrendSavings(SAMPLE_ROWS, restored).map(r => r.type)).toEqual(['SIP', 'Stocks']);
  });

  it('allows toggling Emergency Fund / Lended Loan into trend chart and toggling SIP out', () => {
    let state = setCategoryInTrend(EMPTY_INVESTMENT_PREFS, 'Emergency Fund', true);
    state = setCategoryInTrend(state, 'SIP', false);

    expect(filterTrendSavings(SAMPLE_ROWS, state).map(r => r.type)).toEqual(['Stocks', 'Emergency Fund']);
    expect(filterVisibleSavings(SAMPLE_ROWS, state)).toHaveLength(4);
  });

  it('normalizes invalid stored values safely', () => {
    expect(normalizeInvestmentPrefs(null)).toEqual(EMPTY_INVESTMENT_PREFS);
    expect(normalizeInvestmentPrefs([])).toEqual(EMPTY_INVESTMENT_PREFS);
    expect(
      normalizeInvestmentPrefs({
        hiddenCategories: ['Stocks', 123, 'Stocks', ''],
        trendOverrides: { 'Emergency Fund': true, bad: 'yes' },
      }),
    ).toEqual({
      hiddenCategories: ['Stocks'],
      trendOverrides: { 'Emergency Fund': true },
    });
  });
});
