export const PAGE_SETTINGS = [
  { key: 'budget', label: 'Budget', path: '/budget' },
  { key: 'transactions', label: 'Transactions', path: '/transactions' },
  { key: 'savings', label: 'Savings', path: '/savings' },
  { key: 'incoming', label: 'Incoming', path: '/incoming' },
  { key: 'outgoing', label: 'Outgoing', path: '/outgoing' },
] as const;

export type PageKey = (typeof PAGE_SETTINGS)[number]['key'];
export type PageSettings = Record<PageKey, boolean>;

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  budget: true,
  transactions: true,
  savings: true,
  incoming: true,
  outgoing: true,
};

export function normalizePageSettings(value: unknown): PageSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_PAGE_SETTINGS };
  const record = value as Record<string, unknown>;
  return Object.fromEntries(PAGE_SETTINGS.map(({ key }) => [
    key,
    typeof record[key] === 'boolean' ? record[key] : DEFAULT_PAGE_SETTINGS[key],
  ])) as PageSettings;
}

export function pageForPath(path: string): PageKey | null {
  if (path.startsWith('/budget')) return 'budget';
  if (path.startsWith('/transactions') || path.startsWith('/share-')) return 'transactions';
  if (
    path.startsWith('/savings') || path.startsWith('/portfolio') || path.startsWith('/net-worth') ||
    path.startsWith('/investments') || path.startsWith('/calculators') || path.startsWith('/big-spendings')
  ) return 'savings';
  if (path.startsWith('/incoming')) return 'incoming';
  if (path.startsWith('/outgoing')) return 'outgoing';
  return null;
}

export interface DashboardSourceTotals {
  incoming: number;
  outgoing: number;
  planned: number;
  spent: number;
}

export function calculateDashboardTotals(enabled: PageSettings, source: DashboardSourceTotals) {
  const incoming = enabled.incoming ? source.incoming : 0;
  const outgoing = enabled.outgoing ? source.outgoing : 0;
  const planned = enabled.budget ? source.planned : 0;
  const spent = enabled.budget && enabled.transactions ? source.spent : 0;
  const remaining = incoming - outgoing;
  const moneyToSpend = enabled.budget
    ? remaining - planned + (enabled.transactions ? source.spent : 0)
    : remaining;

  return {
    incoming,
    outgoing,
    planned,
    spent,
    remaining,
    budgetRemaining: enabled.budget && enabled.transactions ? planned - spent : null,
    moneyToSpend,
    showPlanned: enabled.budget,
    showSpent: enabled.budget && enabled.transactions,
    showBudgetRemaining: enabled.budget && enabled.transactions,
    showRemaining: enabled.budget || enabled.transactions,
    showMoneyToSpend: enabled.incoming || enabled.outgoing || enabled.budget,
    showFinancialHealth: enabled.savings,
  };
}

export function visibleBottomTabs(enabled: PageSettings): PageKey[] {
  return (['savings', 'incoming', 'outgoing'] as const).filter(key => enabled[key]);
}

export function hasAnyEnabledPage(enabled: PageSettings): boolean {
  return PAGE_SETTINGS.some(({ key }) => enabled[key]);
}

/**
 * Returns responsive Tailwind grid + per-card span classes so 1..5 visible KPI
 * cards rearrange cleanly without leaving orphan half-width gaps.
 */
export function getStatsGridLayout(count: number): {
  gridClass: string;
  itemClass: (index: number) => string;
} {
  if (count <= 1) {
    return { gridClass: 'grid-cols-1', itemClass: () => 'col-span-1' };
  }
  if (count === 2) {
    return { gridClass: 'grid-cols-2', itemClass: () => 'col-span-1' };
  }
  if (count === 3) {
    return {
      gridClass: 'grid-cols-2 sm:grid-cols-3',
      itemClass: (i) => (i === 2 ? 'col-span-2 sm:col-span-1' : 'col-span-1'),
    };
  }
  if (count === 4) {
    return { gridClass: 'grid-cols-2', itemClass: () => 'col-span-1' };
  }
  // 5 items: 2+2+1(full) on mobile; 3(2-col each) + 2(3-col each) on >=sm
  return {
    gridClass: 'grid-cols-2 sm:grid-cols-6',
    itemClass: (i) => {
      if (i < 3) return 'col-span-1 sm:col-span-2';
      if (i === 3) return 'col-span-1 sm:col-span-3';
      return 'col-span-2 sm:col-span-3';
    },
  };
}
