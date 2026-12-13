import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSalaryBudget, useIncoming, useOutgoing, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { useSavings, useAllSavings } from '@/hooks/useSavings';
import { useLedger } from '@/hooks/useLedger';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { Card, CardContent } from '@/components/ui/card';
import { TrendingDown, ArrowDownCircle, ArrowUpCircle, PiggyBank, Receipt, Activity, Banknote, Shield, Award, Scale, LayoutGrid } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import MonthYearSelector from '@/components/MonthYearSelector';
import BuddyAI from '@/components/BuddyAI';
import { useBadges } from '@/hooks/useBadges';
import { useNetWorthSummary } from '@/hooks/useNetWorth';
import { useCustomLedgers } from '@/hooks/useCustomLedgers';
import { getFlaggedIds } from '@/lib/ledgerMonthFlags';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { calculateDashboardTotals, getStatsGridLayout, hasAnyEnabledPage } from '@/lib/pageSettings';

const COLORS = ['hsl(217, 91%, 60%)', 'hsl(152, 60%, 52%)', 'hsl(38, 92%, 50%)', 'hsl(0, 72%, 51%)', 'hsl(280, 60%, 55%)', 'hsl(180, 60%, 50%)'];
const SAVINGS_COLORS = ['hsl(217, 91%, 60%)', 'hsl(152, 60%, 52%)', 'hsl(38, 92%, 50%)', 'hsl(280, 60%, 55%)', 'hsl(0, 72%, 51%)', 'hsl(180, 60%, 50%)', 'hsl(330, 60%, 55%)'];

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
  const projectAmt = (r: { amount_invested: number | string; month: number; year: number; type: string }) => {
    const amt = Number(r.amount_invested);
    return cv.project(amt, r.month, r.year, r.type);
  };

  const manualSavingsByType: Record<string, number> = {};
  savings.data?.forEach(s => {
    if (s.type !== 'Emergency Fund') {
      manualSavingsByType[s.type] = (manualSavingsByType[s.type] || 0) + projectAmt(s);
    }
  });
  const txSavings = isEnabled('transactions') ? detectSavingsFromTransactions(transactions.data) : {};
  const mergedSavingsByType: Record<string, number> = { ...manualSavingsByType };
  for (const [type, amount] of Object.entries(txSavings)) {
    mergedSavingsByType[type] = (mergedSavingsByType[type] || 0) + amount;
  }
  const totalSavings = isEnabled('savings') ? Object.values(mergedSavingsByType).reduce((s, v) => s + v, 0) : 0;
  const origTotalSavings = isEnabled('savings')
    ? (savings.data || []).filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0)
      + Object.values(txSavings).reduce((s, v) => s + v, 0)
    : 0;

  const emergencyFund = isEnabled('savings') ? allSavings.data?.filter(s => s.type === 'Emergency Fund').reduce((s, r) => s + projectAmt(r), 0) || 0 : 0;
  const allTimeInvestment = isEnabled('savings') ? allSavings.data?.filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + projectAmt(r), 0) || 0 : 0;
  const invCvOn = cv.isAnyOn((allSavings.data || []).filter(s => s.type !== 'Emergency Fund').map(s => s.type));

  // Monthly salary from profile → drives investment %
  const profileQ = useQuery({
    queryKey: ['profile_salary', __dashUser?.id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('monthly_salary').eq('user_id', __dashUser!.id).maybeSingle();
      return Number(data?.monthly_salary || 0);
    },
    enabled: !!__dashUser,
  });
  const monthlySalary = profileQ.data || 0;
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
  const netWorth = useNetWorthSummary();

  const incomeRatio = totalIncoming > 0 ? (discretionarySpending / totalIncoming) * 100 : 0;

  const financialContext = `Income: ${formatAmount(totalIncoming)}, Outgoing: ${formatAmount(totalOutgoing)}, Remaining Balance: ${formatAmount(remainingBalance)}, Budget Planned: ${formatAmount(totalPlanned)}, Budget Spent: ${formatAmount(totalActual)}, Budget Remaining: ${formatAmount(totalVariance)}, Total Savings: ${formatAmount(totalSavings)}, Emergency Fund: ${formatAmount(emergencyFund)}, Savings Rate: ${savingsRate.toFixed(1)}%, Borrowed: ${formatAmount(isEnabled('outgoing') ? borrowed.total : 0)}, Lended: ${formatAmount(isEnabled('incoming') ? lended.total : 0)}.
CYCLE INFO: ${useCycle && salaryDate ? `Salary cycle (day ${salaryDate} of month). ` : 'Calendar month. '}Cycle length: ${totalCycleDays} days. Days elapsed: ${daysElapsed}. Days remaining until next salary/cycle: ${daysRemaining}. Safe daily spend remaining: ${formatAmount(dailySafeSpend)}/day.
BUDGET STATUS: ${budgetStatusLines}.
GOOD SPENDING (investments, rent, utilities, health, education etc.) totalling ${formatAmount(goodSpendingTotal)}: ${goodSpendingList}.
Discretionary spending: ${formatAmount(discretionarySpending)} (${incomeRatio.toFixed(0)}% of income — ${incomeRatio > 40 ? 'HIGH, roast-worthy if asked' : 'reasonable'}).
Recent transactions: ${recentTxSummary}.
All categories breakdown: ${Object.entries(dashboardActualMap).map(([k, v]) => `${k}: ${formatAmount(v)}`).join(', ') || 'none'}.
CURRENT BADGES: ${earnedBadges.map(b => `${b.code} (${b.name})`).join(', ') || 'none'}.
`;

  // Personalized greeting that changes by hour + activity (rotates several times a day)
  const profileNameQ = useQuery({
    queryKey: ['profile_name', __dashUser?.id],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('display_name, username').eq('user_id', __dashUser!.id).maybeSingle();
      return (data?.display_name || data?.username || '').split(' ')[0] || '';
    },
    enabled: !!__dashUser,
  });
  const personalizedGreeting = useMemo(() => {
    const name = profileNameQ.data || 'Buddy';
    const hour = new Date().getHours();
    const tod = hour < 5 ? 'Burning the midnight oil' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : hour < 21 ? 'Good evening' : 'Late night check-in';
    const variants: string[] = [];
    if (investmentPct >= 20) variants.push(`${tod}, ${name}! 🌟 You've invested ${investmentPct.toFixed(0)}% of your salary this month — top tier.`);
    else if (investmentPct >= 10) variants.push(`${tod}, ${name}! You're at ${investmentPct.toFixed(0)}% savings rate. Push a bit more?`);
    else if (monthlySalary > 0) variants.push(`${tod}, ${name}! Savings rate is ${investmentPct.toFixed(0)}% — let's get it higher.`);
    else variants.push(`${tod}, ${name}! Set your salary in Profile so I can coach you better.`);

    if (remainingBalance < 0) variants.push(`${name}, you're ${formatAmount(Math.abs(remainingBalance))} in the red — let's tighten things up.`);
    else variants.push(`${name}, you have ${formatAmount(remainingBalance)} left for the rest of the cycle (${daysRemaining}d).`);
    if (totalSavings > 0) variants.push(`Nice — ${formatAmount(totalSavings)} parked into savings this month, ${name}. Keep stacking.`);
    if (isEnabled('transactions') && (transactions.data || []).length === 0) variants.push(`${name}, no transactions logged yet this cycle. Add one to keep tracking sharp.`);

    const seed = hour + (new Date().getDate() * 7);
    return variants[seed % variants.length];
  }, [profileNameQ.data, investmentPct, monthlySalary, remainingBalance, daysRemaining, totalSavings, transactions.data, formatAmount, isEnabled]);


  // Cards arranged dynamically based on enabled pages
  const stats = [
    ...(isEnabled('incoming') ? [{ label: 'Incoming Balance', value: totalIncoming, icon: ArrowDownCircle, color: 'text-emerald-500', hideable: true, path: '/incoming' }] : []),
    ...(dashboardTotals.showPlanned ? [{ label: 'Planned Budget', value: totalPlanned, icon: PiggyBank, color: 'text-primary', hideable: false, path: '/budget' }] : []),
    ...(isEnabled('outgoing') ? [{ label: 'Outgoing Balance', value: totalOutgoing, icon: ArrowUpCircle, color: 'text-destructive', hideable: true, path: '/outgoing' }] : []),
    ...(dashboardTotals.showSpent ? [{ label: 'Budget Spent', value: totalActual, icon: Receipt, color: 'text-amber-500', hideable: false, path: '/transactions' }] : []),
    ...(dashboardTotals.showBudgetRemaining ? [{ label: 'Budget Remaining', value: totalVariance, icon: TrendingDown, color: totalVariance >= 0 ? 'text-emerald-500' : 'text-destructive', hideable: false, path: '/budget' }] : []),
  ];
  const statsLayout = getStatsGridLayout(stats.length);
  const showSavingsPie = isEnabled('savings') && savingsPieData.length > 0;
  const showExpensePie = isEnabled('transactions') && categoryData.length > 0;
  const visiblePieCount = Number(showSavingsPie) + Number(showExpensePie);
  const anyPageEnabled = hasAnyEnabledPage(pageSettings);

  return (
    <div className="space-y-5 animate-float-up">
      <div className="flex items-start justify-between gap-2">
        <h1 className="text-2xl font-bold text-foreground truncate">Dashboard</h1>
        <MonthYearSelector
          month={month} year={year} onMonthChange={setMonth} onYearChange={setYear}
          hideAmounts={hideAmounts} onHideToggle={setHideAmounts}
        />
      </div>

      {!anyPageEnabled && (
        <Card className="border-0 shadow-sm bg-card rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between gap-3">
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
        <div className={`grid ${statsLayout.gridClass} gap-3 stagger-children`}>
          {stats.map(({ label, value, icon: Icon, color, hideable, path }, index) => (
            <button
              key={label}
              type="button"
              onClick={() => nav(path)}
              className={`text-left ${statsLayout.itemClass(index)} rounded-2xl border-0 shadow-sm bg-gradient-to-br from-card to-muted/30 transition-all duration-300 hover:shadow-md active:scale-[0.98] press-soft p-4`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Icon className={`w-4 h-4 ${color}`} />
                <span className="text-xs text-muted-foreground truncate">{label}</span>
              </div>
              <p className={`text-lg font-bold ${color}`}>{displayAmount(value, hideable)}</p>
            </button>
          ))}
        </div>
      )}

      {dashboardTotals.showMoneyToSpend && (
        <Card className="border-0 shadow-md bg-gradient-to-br from-emerald-500/10 to-teal-500/10 dark:from-emerald-900/20 dark:to-teal-900/20 transition-all duration-300 hover:shadow-lg active:scale-[0.99] press-soft rounded-2xl">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center"><Banknote className="w-5 h-5 text-emerald-500" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Money You Can Spend</p>
                <p className={`text-2xl font-bold ${moneyCanSpend >= 0 ? 'text-emerald-500' : 'text-destructive'}`}>{formatAmount(moneyCanSpend)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {isEnabled('savings') && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => nav('/savings')}
              className="text-left rounded-2xl border-0 shadow-md bg-gradient-to-br from-indigo-500/10 to-blue-500/10 dark:from-indigo-900/20 dark:to-blue-900/20 transition-all duration-300 hover:shadow-lg active:scale-[0.97] press-soft p-4"
            >
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center"><Shield className="w-4 h-4 text-indigo-500" /></div>
                <p className="text-[11px] text-muted-foreground">Emergency Fund</p>
              </div>
              <p className="text-lg font-bold text-indigo-500">{hideAmounts ? '••••••' : formatAmount(emergencyFund)}</p>
            </button>

            <button
              type="button"
              onClick={() => nav('/investments')}
              className="text-left rounded-2xl border-0 shadow-md bg-gradient-to-br from-teal-500/10 to-cyan-500/10 dark:from-teal-900/20 dark:to-cyan-900/20 transition-all duration-300 hover:shadow-lg active:scale-[0.97] press-soft p-4"
            >
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-lg bg-teal-500/20 flex items-center justify-center"><PiggyBank className="w-4 h-4 text-teal-500" /></div>
                <p className="text-[11px] text-muted-foreground">{invCvOn ? 'Investments · Current Value' : 'Investments'}</p>
              </div>
              <p className="text-lg font-bold text-teal-600">{hideAmounts ? '••••••' : formatAmount(allTimeInvestment)}</p>
            </button>
          </div>

          <button
            type="button"
            onClick={() => nav('/net-worth')}
            className="w-full text-left border-0 shadow-md bg-gradient-to-br from-emerald-500/10 via-teal-500/10 to-cyan-500/10 dark:from-emerald-900/20 dark:to-teal-900/20 transition-all duration-300 hover:shadow-lg active:scale-[0.99] press-soft rounded-2xl p-5 block"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center"><Scale className="w-5 h-5 text-emerald-500" /></div>
              <div className="flex-1">
                <p className="text-xs text-muted-foreground">Net Worth</p>
                <p className="text-2xl font-bold text-emerald-500">{hideAmounts ? '••••••' : formatAmount(netWorth.net)}</p>
              </div>
            </div>
          </button>

          <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-indigo-50/30 dark:to-indigo-950/20 rounded-2xl">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-2"><Activity className="w-4 h-4 text-indigo-500" /><span className="text-sm font-semibold text-foreground">Financial Health</span></div>
              <div className="text-center py-1">
                <p className="text-[11px] text-muted-foreground">Monthly Savings Rate</p>
                <p className={`text-3xl font-extrabold ${investmentPct >= 20 ? 'text-emerald-500' : investmentPct >= 10 ? 'text-amber-500' : 'text-destructive'}`}>{investmentPct.toFixed(1)}%</p>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {visiblePieCount > 0 && (
        <div className={`grid grid-cols-1 ${visiblePieCount === 2 ? 'sm:grid-cols-2' : ''} gap-4`}>
          {showSavingsPie && (
            <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-teal-50/30 dark:to-teal-950/20 rounded-2xl">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-3"><PiggyBank className="w-4 h-4 text-teal-500" /><span className="text-sm font-semibold text-foreground">Savings & Investments</span></div>
                <div className="bg-teal-500/10 rounded-lg p-2 mb-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">Total Invested{invCvOn ? ' · Current' : ''}</span>
                    <span className="text-sm font-bold text-teal-600">{formatAmount(totalSavings)}</span>
                  </div>
                  {invCvOn && (
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">Original invested</span>
                      <span className="text-xs font-semibold text-muted-foreground">{formatAmount(origTotalSavings)}</span>
                    </div>
                  )}
                </div>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={savingsPieData} cx="50%" cy="50%" outerRadius={65} dataKey="value" labelLine={false}>
                      {savingsPieData.map((_, i) => <Cell key={i} fill={SAVINGS_COLORS[i % SAVINGS_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatAmount(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {showExpensePie && (
            <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-muted/20 rounded-2xl">
              <CardContent className="p-4">
                <p className="text-sm font-semibold text-foreground mb-3">Expense by Category</p>
                <div className="bg-destructive/10 rounded-lg p-2 mb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">Total Expenses</span>
                    <span className="text-sm font-bold text-destructive">{formatAmount(totalExpenses)}</span>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={categoryData} cx="50%" cy="50%" outerRadius={65} dataKey="value" labelLine={false}>
                      {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatAmount(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {barData.length > 0 && (
        <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-muted/20 rounded-2xl">
          <CardContent className="p-4">
            <p className="text-sm font-semibold mb-3 text-foreground">Planned vs Spent</p>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={barData} onMouseLeave={() => setHoverIdx(null)}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip cursor={{ fill: 'transparent' }} formatter={(v: number) => formatAmount(v)} />
                <Bar dataKey="Planned" radius={[4, 4, 0, 0]} onMouseEnter={(_, idx) => setHoverIdx(idx)}>
                  {barData.map((_, i) => (
                    <Cell key={`p-${i}`} fill="hsl(217, 91%, 60%)"
                      fillOpacity={hoverIdx === null || hoverIdx === i ? 1 : 0.2} />
                  ))}
                </Bar>
                <Bar dataKey="Spent" radius={[4, 4, 0, 0]} onMouseEnter={(_, idx) => setHoverIdx(idx)}>
                  {barData.map((_, i) => (
                    <Cell key={`s-${i}`} fill="hsl(152, 60%, 52%)"
                      fillOpacity={hoverIdx === null || hoverIdx === i ? 1 : 0.2} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <BuddyAI financialContext={financialContext} personalizedGreeting={personalizedGreeting} />

      <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-amber-50/30 dark:to-amber-950/20 rounded-2xl">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Award className="w-4 h-4 text-amber-500" />
            <span className="text-sm font-semibold text-foreground">Badges Earned</span>
            <span className="ml-auto text-xs text-muted-foreground">{earnedBadges.length}</span>
          </div>
          {earnedBadges.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-2">No badges yet — keep budgeting and chatting with Buddy AI!</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {earnedBadges.map(b => (
                <div key={b.id} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gradient-to-br from-amber-500/10 to-orange-500/10 text-xs">
                  <span className="text-base leading-none">{b.icon || '🏅'}</span>
                  <span className="font-medium text-foreground">{b.name}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;
