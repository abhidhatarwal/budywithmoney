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
  if (path.startsWith('/transactions')) return 'transactions';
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
    showFinancialHealth: enabled.savings && enabled.budget && enabled.transactions,
  };
}

export function visibleBottomTabs(enabled: PageSettings): PageKey[] {
  return PAGE_SETTINGS.filter(({ key }) => enabled[key]).map(({ key }) => key);
}

export function visibleNavTabs(enabled: PageSettings, showDashboardTab: boolean): (PageKey | 'dashboard')[] {
  const pages = visibleBottomTabs(enabled);
  return showDashboardTab ? ['dashboard', ...pages] : pages;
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

export interface FinancialContextInput {
  enabled: PageSettings;
  formatAmount: (n: number) => string;
  totalIncoming: number;
  totalOutgoing: number;
  remainingBalance: number;
  totalPlanned: number;
  totalActual: number;
  totalVariance: number;
  totalSavings: number;
  emergencyFund: number;
  savingsRate: number;
  borrowedTotal: number;
  lendedTotal: number;
  useCycle: boolean;
  salaryDate: number | null;
  totalCycleDays: number;
  daysElapsed: number;
  daysRemaining: number;
  dailySafeSpend: number;
  budgetStatusLines: string;
  goodSpendingTotal: number;
  goodSpendingList: string;
  discretionarySpending: number;
  incomeRatio: number;
  recentTxSummary: string;
  categoryBreakdown: string;
  badgesSummary: string;
}

/**
 * Builds the AI financial context strictly from currently enabled pages so
 * disabled modules (like salary/budget or transactions) are never sent to AI.
 */
export function buildFinancialContext(input: FinancialContextInput): string {
  const { enabled, formatAmount } = input;
  const enabledNames = PAGE_SETTINGS.filter(p => enabled[p.key]).map(p => p.label);

  const summaryParts: string[] = [];
  if (enabled.incoming) {
    summaryParts.push(`Income: ${formatAmount(input.totalIncoming)}`);
    summaryParts.push(`Lended: ${formatAmount(input.lendedTotal)}`);
  }
  if (enabled.outgoing) {
    summaryParts.push(`Outgoing: ${formatAmount(input.totalOutgoing)}`);
    summaryParts.push(`Borrowed: ${formatAmount(input.borrowedTotal)}`);
  }
  if (enabled.incoming || enabled.outgoing) {
    summaryParts.push(`Remaining Balance: ${formatAmount(input.remainingBalance)}`);
  }
  if (enabled.budget) {
    summaryParts.push(`Budget Planned: ${formatAmount(input.totalPlanned)}`);
    if (enabled.transactions) {
      summaryParts.push(`Budget Spent: ${formatAmount(input.totalActual)}`);
      summaryParts.push(`Budget Remaining: ${formatAmount(input.totalVariance)}`);
    }
  }
  if (enabled.savings) {
    summaryParts.push(`Total Savings: ${formatAmount(input.totalSavings)}`);
    summaryParts.push(`Emergency Fund: ${formatAmount(input.emergencyFund)}`);
    if (enabled.budget) {
      summaryParts.push(`Savings Rate: ${input.savingsRate.toFixed(1)}%`);
    }
  }

  const lines: string[] = [
    `ENABLED MODULES: ${enabledNames.join(', ') || 'none'}.`,
  ];
  if (summaryParts.length > 0) lines.push(summaryParts.join(', ') + '.');

  if (enabled.budget) {
    const cyclePrefix = input.useCycle && input.salaryDate ? `Salary cycle (day ${input.salaryDate} of month). ` : 'Calendar month. ';
    const dailyPart = (enabled.incoming || enabled.outgoing)
      ? ` Safe daily spend remaining: ${formatAmount(input.dailySafeSpend)}/day.`
      : '';
    lines.push(
      `CYCLE INFO: ${cyclePrefix}Cycle length: ${input.totalCycleDays} days. Days elapsed: ${input.daysElapsed}. Days remaining until next salary/cycle: ${input.daysRemaining}.${dailyPart}`,
    );
    if (enabled.transactions) {
      lines.push(`BUDGET STATUS: ${input.budgetStatusLines}.`);
    }
  } else {
    const dailyPart = (enabled.incoming || enabled.outgoing)
      ? ` Safe daily spend remaining: ${formatAmount(input.dailySafeSpend)}/day.`
      : '';
    lines.push(
      `PERIOD INFO: Calendar month. Period length: ${input.totalCycleDays} days. Days elapsed: ${input.daysElapsed}. Days remaining in month: ${input.daysRemaining}.${dailyPart}`,
    );
  }

  if (enabled.transactions) {
    lines.push(`GOOD SPENDING (investments, rent, utilities, health, education etc.) totalling ${formatAmount(input.goodSpendingTotal)}: ${input.goodSpendingList}.`);
    const discretionaryTail = enabled.incoming
      ? ` (${input.incomeRatio.toFixed(0)}% of income — ${input.incomeRatio > 40 ? 'HIGH, roast-worthy if asked' : 'reasonable'})`
      : '';
    lines.push(`Discretionary spending: ${formatAmount(input.discretionarySpending)}${discretionaryTail}.`);
    lines.push(`Recent transactions: ${input.recentTxSummary}.`);
    lines.push(`All categories breakdown: ${input.categoryBreakdown || 'none'}.`);
  }

  lines.push(`CURRENT BADGES: ${input.badgesSummary}.`);
  return lines.join('\n');
}
