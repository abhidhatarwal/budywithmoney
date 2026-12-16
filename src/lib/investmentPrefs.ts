// Shared per-user preferences for hiding investment categories from all
// calculations across the app and controlling which categories appear in
// the Monthly Investment Trend chart.

export interface InvestmentPrefsState {
  hiddenCategories: string[];
  trendOverrides: Record<string, boolean>;
}

export const EMPTY_INVESTMENT_PREFS: InvestmentPrefsState = {
  hiddenCategories: [],
  trendOverrides: {},
};

function norm(category: string): string {
  return category.trim().toLowerCase();
}

export function isDefaultTrendExcluded(category: string): boolean {
  const c = norm(category);
  if (!c) return false;
  if (c === 'emergency fund') return true;
  if (c === 'lended' || c === 'lended loan' || c === 'lended loans') return true;
  return c.includes('lended') && c.includes('loan');
}

export function normalizeInvestmentPrefs(raw: unknown): InvestmentPrefsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { hiddenCategories: [], trendOverrides: {} };
  }
  const obj = raw as Record<string, unknown>;
  const hiddenCategories = Array.isArray(obj.hiddenCategories)
    ? [...new Set(obj.hiddenCategories.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))]
    : [];
  const trendOverrides: Record<string, boolean> = {};
  if (obj.trendOverrides && typeof obj.trendOverrides === 'object' && !Array.isArray(obj.trendOverrides)) {
    for (const [k, v] of Object.entries(obj.trendOverrides as Record<string, unknown>)) {
      if (typeof v === 'boolean' && k.trim()) {
        trendOverrides[k] = v;
      }
    }
  }
  return { hiddenCategories, trendOverrides };
}

export function isCategoryHidden(state: InvestmentPrefsState, category: string): boolean {
  const target = norm(category);
  return state.hiddenCategories.some(c => norm(c) === target);
}

export function isCategoryInTrend(state: InvestmentPrefsState, category: string): boolean {
  if (isCategoryHidden(state, category)) return false;
  const target = norm(category);
  const overrideEntry = Object.entries(state.trendOverrides).find(([k]) => norm(k) === target);
  if (overrideEntry !== undefined) return overrideEntry[1];
  return !isDefaultTrendExcluded(category);
}

export function setCategoryHidden(
  state: InvestmentPrefsState,
  category: string,
  hidden: boolean,
): InvestmentPrefsState {
  const target = norm(category);
  const nextHidden = state.hiddenCategories.filter(c => norm(c) !== target);
  if (hidden) nextHidden.push(category);
  return { ...state, hiddenCategories: nextHidden };
}

export function setCategoryInTrend(
  state: InvestmentPrefsState,
  category: string,
  include: boolean,
): InvestmentPrefsState {
  const target = norm(category);
  const nextOverrides: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(state.trendOverrides)) {
    if (norm(k) !== target) nextOverrides[k] = v;
  }
  nextOverrides[category] = include;
  return { ...state, trendOverrides: nextOverrides };
}

export function filterVisibleSavings<T extends { type: string }>(
  rows: T[] | undefined,
  state: InvestmentPrefsState,
): T[] {
  return (rows || []).filter(r => !isCategoryHidden(state, r.type));
}

export function filterTrendSavings<T extends { type: string }>(
  rows: T[] | undefined,
  state: InvestmentPrefsState,
): T[] {
  return (rows || []).filter(r => isCategoryInTrend(state, r.type));
}
