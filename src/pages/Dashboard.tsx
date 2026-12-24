import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSalaryBudget, useIncoming, useOutgoing, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { useSavings, useAllSavings } from '@/hooks/useSavings';
import { useLedger } from '@/hooks/useLedger';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { Card, CardContent } from '@/components/ui/card';
import { TrendingDown, ArrowDownCircle, ArrowUpCircle, PiggyBank, Receipt, Banknote, Award, LayoutGrid, Plus, Camera, ChevronRight } from 'lucide-react';
import { Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import MonthYearSelector from '@/components/MonthYearSelector';
import DonutChartBody from '@/components/DonutChartBody';
import BadgesDialog, { type BadgeDef } from '@/components/BadgesDialog';
import BuddyAI from '@/components/BuddyAI';
import { useBadges, SYSTEM_BADGES } from '@/hooks/useBadges';
import { useCustomLedgers } from '@/hooks/useCustomLedgers';
import { getFlaggedIds } from '@/lib/ledgerMonthFlags';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { buildFinancialContext, calculateDashboardTotals, getStatsGridLayout, hasAnyEnabledPage } from '@/lib/pageSettings';

const COLORS = ['#065F46', '#10B981', '#34D399', '#047857', '#0D9488', '#6EE7B7'];
const SAVINGS_COLORS = ['#065F46', '#10B981', '#34D399', '#059669', '#14B8A6', '#047857', '#6EE7B7'];

const SAVINGS_CATEGORY_MAP: Record<string, string> = {
  'pf': 'PF', 'provident fund': 'PF', 'epf': 'PF',
  'sip': 'SIP', 'mutual fund': 'Mutual Funds', 'mutual funds': 'Mutual Funds',
  'stocks': 'Stocks', 'stock': 'Stocks', 'shares': 'Stocks',
  'fd': 'FD', 'fixed deposit': 'FD',
  'crypto': 'Crypto', 'bitcoin': 'Crypto',
};

// Categories considered "good spending" — won't be roasted by AI/alerts
const GOOD_SPENDING = new Set([
  'pf', 'provident fund', 'epf', 'sip', 'mutual fund', 'mutual funds',
  'stocks', 'stock', 'shares', 'fd', 'fixed deposit', 'crypto',
  'investment', 'investments', 'health', 'medical', 'insurance',
  'education', 'books', 'learning', 'rent', 'electricity bill', 'utilities',
  'emergency fund', 'donation', 'charity', 'gym', 'fitness',
]);

function detectSavingsFromTransactions(transactions: any[] | undefined): Record<string, number> {
  const map: Record<string, number> = {};
  if (!transactions) return map;
  for (const t of transactions) {
    const key = t.category_name?.toLowerCase();
    const savingsType = SAVINGS_CATEGORY_MAP[key];
    if (savingsType) map[savingsType] = (map[savingsType] || 0) + Number(t.amount);
  }
  return map;
}

const Dashboard = () => {
  const nav = useNavigate();
  const { month, year, setMonth, setYear, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { settings: pageSettings, isEnabled } = usePageAccess();
  const { formatAmount } = useCurrency();
  const [hideAmounts, setHideAmounts] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const budget = useSalaryBudget(month, year);
  const incoming = useIncoming(month, year);
  const outgoing = useOutgoing(month, year);
  const transactions = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const savings = useSavings(month, year);
  const allSavings = useAllSavings();
  const dashWinStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const dashWinEnd = useCycle && salaryDate ? cycleEnd : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
  const lended = useLedger('lended', dashWinStart, dashWinEnd);
  const borrowed = useLedger('borrowed', dashWinStart, dashWinEnd);
  const actualMap = useActualByCategory(transactions.data);

  const dashboardActualMap = isEnabled('transactions') ? actualMap : {};

  // Custom ledger totals for current window — to match Incoming/Outgoing pages.
  // EMI ledger is recurring and intentionally excluded from dashboard outgoing total.
  const { user: __dashUser } = useAuth();
  const fmtD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const outLedgersDash = useCustomLedgers('out');
  const inLedgersDash = useCustomLedgers('in');
  const emiLedgerId = (outLedgersDash.data || []).find(l => l.name.trim().toLowerCase() === 'emis')?.id;
  // Per-month flags (localStorage) for hidden / settled (this month only)
  const allLedgerIds = [
    ...((outLedgersDash.data || []).map(l => l.id)),
    ...((inLedgersDash.data || []).map(l => l.id)),
  ];
  const monthHiddenIds = getFlaggedIds('hidden', allLedgerIds, year, month);
  const monthSettledIds = getFlaggedIds('settled', allLedgerIds, year, month);
  const monthRemovedIds = getFlaggedIds('removed', allLedgerIds, year, month);
  const syncedIds = new Set<string>([
    ...((outLedgersDash.data || []).filter(l => l.synced).map(l => l.id)),
    ...((inLedgersDash.data || []).filter(l => l.synced).map(l => l.id)),
  ]);
  const ledgerTotalsQ = useQuery({
    queryKey: ['custom_ledger_totals_dash', __dashUser?.id, fmtD(dashWinStart), fmtD(dashWinEnd), emiLedgerId || 'noemi', [...monthHiddenIds].sort().join(','), [...monthSettledIds].sort().join(','), [...monthRemovedIds].sort().join(','), [...syncedIds].sort().join(',')],
    queryFn: async () => {
      // Windowed entries (non-synced, non-hidden, non-EMI)
      const { data: windowed, error } = await supabase.from('ledger_entries' as any)
        .select('custom_ledger_id, amount, is_settled, ledger_type')
        .gte('date', fmtD(dashWinStart)).lt('date', fmtD(dashWinEnd))
        .not('custom_ledger_id', 'is', null);
      if (error) throw error;
      // All-time entries from synced ledgers
      let syncedRows: any[] = [];
      if (syncedIds.size > 0) {
        const { data: sData, error: sErr } = await supabase.from('ledger_entries' as any)
          .select('custom_ledger_id, amount, is_settled, ledger_type')
          .in('custom_ledger_id', [...syncedIds]);
        if (sErr) throw sErr;
        syncedRows = sData || [];
      }
      let inSum = 0, outSum = 0;
      const acc = (r: any) => {
        if (r.is_settled) return;
        if (monthSettledIds.has(r.custom_ledger_id)) return;
        if (monthHiddenIds.has(r.custom_ledger_id)) return;
        if (monthRemovedIds.has(r.custom_ledger_id)) return;
        if (emiLedgerId && r.custom_ledger_id === emiLedgerId) return;
        if (r.ledger_type === 'lended') inSum += Number(r.amount);
        else if (r.ledger_type === 'borrowed') outSum += Number(r.amount);
      };
      for (const r of (windowed as any[])) {
        if (syncedIds.has(r.custom_ledger_id)) continue; // counted via syncedRows
        acc(r);
      }
      for (const r of syncedRows) acc(r);
      return { inSum, outSum };
    },
    enabled: !!__dashUser && (isEnabled('incoming') || isEnabled('outgoing')),
  });
  const customInTotal = isEnabled('incoming') ? (ledgerTotalsQ.data?.inSum || 0) : 0;
  const customOutTotal = isEnabled('outgoing') ? (ledgerTotalsQ.data?.outSum || 0) : 0;

  // EMI total (all entries, recurring across months) — included only when user toggles "Include EMIs"
  const emiTotalQ = useQuery({
    queryKey: ['emi_total', __dashUser?.id, emiLedgerId],
    queryFn: async () => {
      if (!emiLedgerId) return 0;
      const { data } = await supabase.from('ledger_entries' as any)
        .select('amount, is_settled').eq('custom_ledger_id', emiLedgerId);
      return (data || []).filter((e: any) => !e.is_settled).reduce((s: number, e: any) => s + Number(e.amount), 0);
    },
    enabled: !!__dashUser && !!emiLedgerId && isEnabled('outgoing'),
  });
  const [includeEmi, setIncludeEmi] = useState<boolean>(() => {
    try { return localStorage.getItem('bwm_include_emi') === '1'; } catch { return false; }
  });
  useEffect(() => {
    const read = () => { try { setIncludeEmi(localStorage.getItem('bwm_include_emi') === '1'); } catch { /* ignore */ } };
    window.addEventListener('storage', read);
    const i = setInterval(read, 1500);
    return () => { window.removeEventListener('storage', read); clearInterval(i); };
  }, []);
  const emiInclusion = isEnabled('outgoing') && includeEmi ? (emiTotalQ.data || 0) : 0;

  const dashboardTotals = calculateDashboardTotals(pageSettings, {
    incoming: (incoming.data?.reduce((s, r) => s + Number(r.amount), 0) || 0) + customInTotal,
    outgoing: (outgoing.data?.reduce((s, r) => s + Number(r.amount), 0) || 0) + customOutTotal + emiInclusion,
    planned: budget.data?.reduce((s, r) => s + Number(r.planned), 0) || 0,
    spent: Object.values(dashboardActualMap).reduce((s, v) => s + v, 0),
  });
  const totalPlanned = dashboardTotals.planned;
  const totalActual = dashboardTotals.spent;
  const totalIncoming = dashboardTotals.incoming;
  const totalOutgoing = dashboardTotals.outgoing;
  const remainingBalance = dashboardTotals.remaining;
  const totalVariance = dashboardTotals.budgetRemaining ?? 0;
  const moneyCanSpend = dashboardTotals.moneyToSpend;

  const cv = useCurrentValue();
  const { filterVisible, isHidden } = useInvestmentPrefs();
  const visibleSavings = useMemo(() => filterVisible(savings.data), [filterVisible, savings.data]);
  const visibleAllSavings = useMemo(() => filterVisible(allSavings.data), [filterVisible, allSavings.data]);
  const projectAmt = (r: { amount_invested: number | string; month: number; year: number; type: string }) => {
    const amt = Number(r.amount_invested);
    return cv.project(amt, r.month, r.year, r.type);
  };

  const manualSavingsByType: Record<string, number> = {};
  visibleSavings.forEach(s => {
    if (s.type !== 'Emergency Fund') {
      manualSavingsByType[s.type] = (manualSavingsByType[s.type] || 0) + projectAmt(s);
    }
  });
  const rawTxSavings = isEnabled('transactions') ? detectSavingsFromTransactions(transactions.data) : {};
  const txSavings = Object.fromEntries(
    Object.entries(rawTxSavings).filter(([type]) => !isHidden(type)),
  );
  const mergedSavingsByType: Record<string, number> = { ...manualSavingsByType };
  for (const [type, amount] of Object.entries(txSavings)) {
    mergedSavingsByType[type] = (mergedSavingsByType[type] || 0) + amount;
  }
  const totalSavings = isEnabled('savings') ? Object.values(mergedSavingsByType).reduce((s, v) => s + v, 0) : 0;
  const origTotalSavings = isEnabled('savings')
    ? visibleSavings.filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0)
      + Object.values(txSavings).reduce((s, v) => s + v, 0)
    : 0;

  const emergencyFund = isEnabled('savings') ? visibleAllSavings.filter(s => s.type === 'Emergency Fund').reduce((s, r) => s + projectAmt(r), 0) : 0;
  const coreInvestments = isEnabled('savings') ? visibleAllSavings.filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + projectAmt(r), 0) : 0;
  const allTimeInvestment = coreInvestments + emergencyFund;
  const invCvOn = cv.isAnyOn(visibleAllSavings.map(s => s.type));

  // Monthly salary from profile → drives investment %
  const profileQ = useQuery({
    queryKey: ['profile_salary', __dashUser?.id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('monthly_salary').eq('user_id', __dashUser!.id).maybeSingle();
      return Number(data?.monthly_salary || 0);
    },
    enabled: !!__dashUser && isEnabled('budget') && isEnabled('savings'),
  });
  const monthlySalary = (isEnabled('budget') && isEnabled('savings')) ? (profileQ.data || 0) : 0;
  // Investment % = THIS MONTH investments / monthly salary
  const investmentPct = monthlySalary > 0 ? (totalSavings / monthlySalary) * 100 : 0;

  const savingsRate = totalPlanned > 0 ? (totalSavings / totalPlanned) * 100 : 0;
  const categoryData = Object.entries(dashboardActualMap).map(([name, value]) => ({ name, value }));
  const barData = dashboardTotals.showBudgetRemaining ? budget.data?.map(r => ({ name: r.source, Planned: Number(r.planned), Spent: dashboardActualMap[r.source] || 0 })) || [] : [];
  const savingsPieData = Object.entries(mergedSavingsByType).filter(([, v]) => v > 0).map(([name, value]) => ({ name, value }));

  const displayAmount = (val: number, canHide = false) => {
    if (canHide && hideAmounts) return '••••••';
    return formatAmount(val);
  };

  const totalExpenses = categoryData.reduce((s, d) => s + d.value, 0);

  // Categorize spending into "good" vs "discretionary" for AI
  const goodSpendingTotal = Object.entries(dashboardActualMap).filter(([k]) => GOOD_SPENDING.has(k.toLowerCase())).reduce((s, [, v]) => s + v, 0);
  const discretionarySpending = totalActual - goodSpendingTotal;
  const goodSpendingList = Object.entries(dashboardActualMap).filter(([k]) => GOOD_SPENDING.has(k.toLowerCase())).map(([k, v]) => `${k}: ${formatAmount(v)}`).join(', ') || 'none';

  // Cycle / time-of-month context for AI
  const today = new Date();
  const msInDay = 86400000;
  const cycleStartDate = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const cycleEndDate = useCycle && salaryDate ? cycleEnd : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
  const totalCycleDays = Math.max(1, Math.round((cycleEndDate.getTime() - cycleStartDate.getTime()) / msInDay));
  const daysElapsed = Math.max(0, Math.min(totalCycleDays, Math.round((today.getTime() - cycleStartDate.getTime()) / msInDay)));
  const daysRemaining = Math.max(0, totalCycleDays - daysElapsed);
  const dailySafeSpend = daysRemaining > 0 ? remainingBalance / daysRemaining : 0;

  // Budget status per category for AI checks
  const budgetStatusLines = (isEnabled('budget') && isEnabled('transactions') ? budget.data || [] : []).map(r => {
    const planned = Number(r.planned);
    const spent = actualMap[r.source] || 0;
    if (planned <= 0) return null;
    const pct = (spent / planned) * 100;
    const status = pct > 100 ? 'OVER-BUDGET' : pct > 85 ? 'near-limit' : 'on-track';
    return `${r.source}: ${formatAmount(spent)}/${formatAmount(planned)} (${pct.toFixed(0)}%, ${status})`;
  }).filter(Boolean).join('; ') || 'No budgets set';

  // Top recent transaction categories (what they're actually buying)
  const recentTxSummary = isEnabled('transactions') ? (transactions.data || []).slice(0, 8).map(t => `${t.category_name} ${formatAmount(Number(t.amount))}`).join(', ') || 'no recent transactions' : 'transactions are disabled';

  const badges = useBadges();
  const earnedBadges = badges.data || [];

  const incomeRatio = totalIncoming > 0 ? (discretionarySpending / totalIncoming) * 100 : 0;

  const financialContext = buildFinancialContext({
    enabled: pageSettings,
    formatAmount,
    totalIncoming,
    totalOutgoing,
    remainingBalance,
    totalPlanned,
    totalActual,
    totalVariance,
    totalSavings,
    emergencyFund,
    savingsRate,
    borrowedTotal: isEnabled('outgoing') ? borrowed.total : 0,
    lendedTotal: isEnabled('incoming') ? lended.total : 0,
    useCycle,
    salaryDate,
    totalCycleDays,
    daysElapsed,
    daysRemaining,
    dailySafeSpend,
    budgetStatusLines,
    goodSpendingTotal,
    goodSpendingList,
    discretionarySpending,
    incomeRatio,
    recentTxSummary,
    categoryBreakdown: Object.entries(dashboardActualMap).map(([k, v]) => `${k}: ${formatAmount(v)}`).join(', '),
    badgesSummary: earnedBadges.map(b => `${b.code} (${b.name})`).join(', ') || 'none',
  });

  // Personalized greeting that changes by hour + activity and respects enabled pages
  const profileNameQ = useQuery({
    queryKey: ['profile_name', __dashUser?.id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('display_name, username').eq('user_id', __dashUser!.id).maybeSingle();
      return (data?.display_name || data?.username || '').split(' ')[0] || '';
    },
    enabled: !!__dashUser,
  });
  const personalizedGreeting = useMemo(() => {
    const name = profileNameQ.data || 'there';
    const hour = new Date().getHours();
    const tod = hour < 5 ? 'Burning the midnight oil' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : hour < 21 ? 'Good evening' : 'Late night check-in';
    const variants: string[] = [];
    if (isEnabled('budget') && isEnabled('savings')) {
      if (investmentPct >= 20) variants.push(`${tod}, ${name}! 🌟 You've invested ${investmentPct.toFixed(0)}% of your salary this month — top tier.`);
      else if (investmentPct >= 10) variants.push(`${tod}, ${name}! You're at ${investmentPct.toFixed(0)}% savings rate. Push a bit more?`);
      else if (monthlySalary > 0) variants.push(`${tod}, ${name}! Savings rate is ${investmentPct.toFixed(0)}% — let's get it higher.`);
      else variants.push(`${tod}, ${name}! Set your salary in Profile so I can coach you better.`);
    }

    if (isEnabled('incoming') || isEnabled('outgoing')) {
      if (remainingBalance < 0) variants.push(`${name}, you're ${formatAmount(Math.abs(remainingBalance))} in the red — let's tighten things up.`);
      else variants.push(`${name}, you have ${formatAmount(remainingBalance)} remaining for this period (${daysRemaining}d left).`);
    }
    if (isEnabled('savings') && totalSavings > 0) variants.push(`Nice — ${formatAmount(totalSavings)} parked into savings this month, ${name}. Keep stacking.`);
    if (isEnabled('transactions') && (transactions.data || []).length === 0) variants.push(`${name}, no transactions logged yet this period. Add one to keep tracking sharp.`);
    if (variants.length === 0) variants.push(`${tod}, ${name}! Ask me anything about your finances.`);

    const seed = hour + (new Date().getDate() * 7);
    return variants[seed % variants.length];
  }, [profileNameQ.data, investmentPct, monthlySalary, remainingBalance, daysRemaining, totalSavings, transactions.data, formatAmount, isEnabled]);


  // Cards arranged dynamically based on enabled pages
  const stats = [
    ...(isEnabled('incoming') ? [{ label: 'Incoming', value: totalIncoming, icon: ArrowDownCircle, color: 'text-emerald-500', hideable: true, path: '/incoming' }] : []),
    ...(dashboardTotals.showPlanned ? [{ label: 'Planned', value: totalPlanned, icon: PiggyBank, color: 'text-primary', hideable: false, path: '/budget' }] : []),
    ...(isEnabled('outgoing') ? [{ label: 'Outgoing', value: totalOutgoing, icon: ArrowUpCircle, color: 'text-destructive', hideable: true, path: '/outgoing' }] : []),
    ...(dashboardTotals.showSpent ? [{ label: 'Spent', value: totalActual, icon: Receipt, color: 'text-[#065F46] dark:text-[#34D399]', hideable: false, path: '/transactions' }] : []),
    ...(dashboardTotals.showBudgetRemaining ? [{ label: 'Budget Left', value: totalVariance, icon: TrendingDown, color: totalVariance >= 0 ? 'text-emerald-500' : 'text-destructive', hideable: false, path: '/budget' }] : []),
  ];
  const statsLayout = getStatsGridLayout(stats.length);
  const { features: betaFeatures } = useBetaFeatures();
  const quickActions = [
    ...(isEnabled('transactions') ? [{ label: 'Add Expense', icon: Plus, path: '/transactions/new' }] : []),
    ...(isEnabled('transactions') && betaFeatures.scanReceipt ? [{ label: 'Scan Receipt', icon: Camera, path: '/transactions/scan' }] : []),
  ];
  const showSpendHero = dashboardTotals.showMoneyToSpend;
  const showInvHero = isEnabled('savings');
  const showSavingsPie = isEnabled('savings') && savingsPieData.length > 0;
  const showExpensePie = isEnabled('transactions') && categoryData.length > 0;
  const showBudgetBar = barData.length > 0;
  const chartTabs = [
    ...(showExpensePie ? [{ key: 'expenses' as const, label: 'Expenses' }] : []),
    ...(showSavingsPie ? [{ key: 'savings' as const, label: 'Savings' }] : []),
    ...(showBudgetBar ? [{ key: 'budget' as const, label: 'Budget' }] : []),
  ];
  const [chartTab, setChartTab] = useState<'expenses' | 'savings' | 'budget'>('expenses');
  const activeChart = chartTabs.find(t => t.key === chartTab)?.key ?? chartTabs[0]?.key ?? null;

  const [badgesOpen, setBadgesOpen] = useState(false);
  const earnedMap = new Map(earnedBadges.map(b => [b.code, b]));
  const allBadges: BadgeDef[] = [
    ...SYSTEM_BADGES.map(def => ({
      id: def.code,
      label: `${def.icon} ${def.name}`,
      desc: def.description,
      detail: def.description,
      earned: !!earnedMap.get(def.code),
      icon: def.icon,
      name: def.name,
    })),
    ...earnedBadges
      .filter(r => !SYSTEM_BADGES.some(s => s.code === r.code))
      .map(r => ({
        id: r.code,
        label: `${r.icon || '🏅'} ${r.name}`,
        desc: r.description || '',
        detail: r.description || '',
        earned: true,
        icon: r.icon || '🏅',
        name: r.name,
      })),
  ];

  const anyPageEnabled = hasAnyEnabledPage(pageSettings);

  return (
    <div className="space-y-3.5 animate-float-up">
      <div className="flex items-start justify-between gap-2">
        <h1 className="text-2xl font-bold text-foreground truncate">Dashboard</h1>
        <MonthYearSelector
          month={month} year={year} onMonthChange={setMonth} onYearChange={setYear}
          hideAmounts={hideAmounts} onHideToggle={setHideAmounts}
        />
      </div>

      {quickActions.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-thin">
          {quickActions.map(({ label: qLabel, icon: QIcon, path }) => (
            <button
              key={qLabel}
              type="button"
              onClick={() => nav(path)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border/60 dark:border-white/[0.08] shadow-sm text-xs font-semibold text-foreground hover:border-primary/40 hover:bg-primary/5 active:scale-95 transition"
            >
              <QIcon className="w-3.5 h-3.5 text-primary" />
              <span>{qLabel}</span>
            </button>
          ))}
        </div>
      )}

      {!anyPageEnabled && (
        <Card className="shadow-sm bg-card rounded-2xl">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <LayoutGrid className="w-5 h-5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">All finance pages are hidden</p>
                <p className="text-xs text-muted-foreground">Enable pages in Menu → Pages to view cards here.</p>
              </div>
            </div>
            <button
              onClick={() => nav('/menu/pages')}
              className="shrink-0 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground active:scale-95 transition"
            >
              Manage Pages
            </button>
          </CardContent>
        </Card>
      )}

      {stats.length > 0 && (
        <div className={`grid ${statsLayout.gridClass} gap-2.5 stagger-children`}>
          {stats.map(({ label, value, icon: Icon, color, hideable, path }, index) => (
            <button
              key={label}
              type="button"
              onClick={() => nav(path)}
              className={`text-left ${statsLayout.itemClass(index)} rounded-2xl border border-border/50 dark:border-white/[0.07] shadow-sm bg-gradient-to-br from-card to-muted/30 transition-all duration-300 hover:shadow-md active:scale-[0.98] press-soft p-3.5`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${color}`} />
                <span className="text-[11px] font-medium text-muted-foreground truncate">{label}</span>
              </div>
              <p className={`text-base font-bold tabular-nums truncate ${color}`}>{displayAmount(value, hideable)}</p>
            </button>
          ))}
        </div>
      )}

      {(showSpendHero || showInvHero) && (
        <div className={`grid ${showSpendHero && showInvHero ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
          {showSpendHero && (
            <Card className="shadow-md bg-gradient-to-br from-emerald-500/10 to-teal-500/10 dark:from-emerald-900/20 dark:to-teal-900/20 rounded-3xl">
              <CardContent className="p-4 flex flex-col justify-between h-full gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-[11px] font-medium text-muted-foreground leading-tight">Can Spend</p>
                </div>
                <p className={`text-xl font-extrabold tabular-nums truncate ${moneyCanSpend >= 0 ? 'text-emerald-600 dark:text-[#34D399]' : 'text-destructive'}`}>
                  {formatAmount(moneyCanSpend)}
                </p>
              </CardContent>
            </Card>
          )}

          {showInvHero && (
            <button
              type="button"
              onClick={() => nav('/investments')}
              className="text-left border border-border/50 dark:border-white/[0.07] shadow-md bg-gradient-to-br from-[#065F46]/12 via-[#10B981]/10 to-[#34D399]/12 dark:from-[#065F46]/30 dark:to-[#10B981]/20 transition-all duration-300 hover:shadow-lg active:scale-[0.98] press-soft rounded-3xl p-4 flex flex-col justify-between gap-2 min-w-0"
            >
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#10B981]/20 flex items-center justify-center shrink-0">
                    <PiggyBank className="w-4 h-4 text-[#10B981]" />
                  </div>
                  <p className="text-[11px] font-medium text-muted-foreground leading-tight truncate">
                    {invCvOn ? 'Investments · Est.' : 'Investments'}
                  </p>
                </div>
                {dashboardTotals.showFinancialHealth && (
                  <span
                    className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                      investmentPct >= 20
                        ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                        : investmentPct >= 10
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                    title="Monthly Savings Rate"
                  >
                    {investmentPct.toFixed(0)}%
                  </span>
                )}
              </div>
              <p className="text-xl font-extrabold tabular-nums text-[#065F46] dark:text-[#34D399] truncate">
                {hideAmounts ? '••••••' : formatAmount(allTimeInvestment)}
              </p>
            </button>
          )}
        </div>
      )}

      {activeChart && (
        <Card className="shadow-sm bg-gradient-to-br from-card to-muted/20 rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm font-semibold text-foreground">
                {activeChart === 'expenses' ? 'Expense Breakdown' : activeChart === 'savings' ? 'Monthly Savings' : 'Planned vs Spent'}
              </p>
              {chartTabs.length > 1 && (
                <div className="inline-flex items-center rounded-full bg-muted/70 p-0.5">
                  {chartTabs.map(t => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setChartTab(t.key)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                        activeChart === t.key
                          ? 'bg-card text-foreground shadow-sm font-semibold'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeChart === 'expenses' && (
              <DonutChartBody
                data={categoryData}
                colors={COLORS}
                centerLabel="Spent"
                centerValue={formatAmount(totalExpenses)}
                formatAmount={formatAmount}
                height={176}
              />
            )}

            {activeChart === 'savings' && (
              <div className="space-y-2">
                {invCvOn && (
                  <p className="text-[11px] text-muted-foreground text-right tabular-nums">
                    Original invested: {formatAmount(origTotalSavings)}
                  </p>
                )}
                <DonutChartBody
                  data={savingsPieData}
                  colors={SAVINGS_COLORS}
                  centerLabel={invCvOn ? 'Current' : 'Saved'}
                  centerValue={formatAmount(totalSavings)}
                  formatAmount={formatAmount}
                  height={176}
                />
              </div>
            )}

            {activeChart === 'budget' && (
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={barData} onMouseLeave={() => setHoverIdx(null)}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip cursor={{ fill: 'transparent' }} formatter={(v: number) => formatAmount(v)} />
                  <Bar dataKey="Planned" radius={[4, 4, 0, 0]} onMouseEnter={(_, idx) => setHoverIdx(idx)}>
                    {barData.map((_, i) => (
                      <Cell key={`p-${i}`} fill="#065F46" fillOpacity={hoverIdx === null || hoverIdx === i ? 1 : 0.2} />
                    ))}
                  </Bar>
                  <Bar dataKey="Spent" radius={[4, 4, 0, 0]} onMouseEnter={(_, idx) => setHoverIdx(idx)}>
                    {barData.map((_, i) => (
                      <Cell key={`s-${i}`} fill="#10B981" fillOpacity={hoverIdx === null || hoverIdx === i ? 1 : 0.2} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      )}

      <BuddyAI financialContext={financialContext} personalizedGreeting={personalizedGreeting} defaultCollapsed />

      <button
        type="button"
        onClick={() => setBadgesOpen(true)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border border-border/50 dark:border-white/[0.07] bg-gradient-to-br from-card to-[#10B981]/10 dark:to-[#065F46]/20 shadow-sm hover:shadow active:scale-[0.99] transition text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Award className="w-4 h-4 text-[#10B981] shrink-0" />
          <span className="text-xs font-semibold text-foreground">Badges Earned</span>
          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399] tabular-nums">
            {earnedBadges.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {earnedBadges.slice(0, 3).map(b => (
            <span key={b.id} className="text-sm leading-none">{b.icon || '🏅'}</span>
          ))}
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </div>
      </button>

      <BadgesDialog open={badgesOpen} onOpenChange={setBadgesOpen} badges={allBadges} />
    </div>
  );
};

export default Dashboard;
