import { useMonthYear } from '@/contexts/MonthYearContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, Wallet, ArrowDownCircle, ArrowUpCircle, PiggyBank, ArrowRightLeft, Home } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import ClearDataDialog from '@/components/ClearDataDialog';
import { cn } from '@/lib/utils';
import { useSalaryBudget, useIncoming, useOutgoing, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { useSavings, useAllSavings } from '@/hooks/useSavings';
import { useBadges, SYSTEM_BADGES } from '@/hooks/useBadges';
import { useSwipeNavigation } from '@/hooks/useSwipeNavigation';
import { useAppearance } from '@/contexts/AppearanceContext';
import { useState } from 'react';
import BadgesDialog, { type BadgeDef } from '@/components/BadgesDialog';
import FloatingCalculator from '@/components/FloatingCalculator';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';

const DASHBOARD_TAB = { key: 'dashboard', path: '/', label: 'Home', icon: Home } as const;

const tabs = [
  { key: 'budget', path: '/budget', label: 'Budget', icon: Wallet },
  { key: 'transactions', path: '/transactions', label: 'Txns', icon: ArrowRightLeft },
  { key: 'savings', path: '/savings', label: 'Save', icon: PiggyBank },
  { key: 'incoming', path: '/incoming', label: 'In', icon: ArrowDownCircle },
  { key: 'outgoing', path: '/outgoing', label: 'Out', icon: ArrowUpCircle },
] as const;

const AppLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { month, year, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { isEnabled, showDashboardTab } = usePageAccess();
  const { filterVisible } = useInvestmentPrefs();
  const budget = useSalaryBudget(month, year);
  const incoming = useIncoming(month, year);
  const outgoing = useOutgoing(month, year);
  const transactions = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const savings = useSavings(month, year);
  const allSavings = useAllSavings();
  const actualMap = useActualByCategory(transactions.data);
  const [badgesOpen, setBadgesOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const badgesHook = useBadges();
  const { features } = useBetaFeatures();

  useSwipeNavigation();

  const visibleTabs = [
    ...(showDashboardTab ? [DASHBOARD_TAB] : []),
    ...tabs.filter(({ key }) => isEnabled(key)),
  ];
  const hasBottomNav = visibleTabs.length > 0;

  // Compute badge context
  const totalPlanned = isEnabled('budget') ? budget.data?.reduce((s, r) => s + Number(r.planned), 0) || 0 : 0;
  const totalActual = isEnabled('budget') && isEnabled('transactions') ? Object.values(actualMap).reduce((s, v) => s + v, 0) : 0;
  const totalIncoming = isEnabled('incoming') ? incoming.data?.reduce((s, r) => s + Number(r.amount), 0) || 0 : 0;
  const visibleSavings = filterVisible(savings.data);
  const visibleAllSavings = filterVisible(allSavings.data);
  const totalSavingsVal = isEnabled('savings') ? visibleSavings.filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0) : 0;
  const emergencyFund = isEnabled('savings') ? visibleAllSavings.filter(s => s.type === 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0) : 0;
  const totalVariance = isEnabled('budget') && isEnabled('transactions')
    ? budget.data?.reduce((s, r) => s + (Number(r.planned) - (actualMap[r.source] || 0)), 0) || 0
    : 0;
  const savingsRate = totalPlanned > 0 ? (totalSavingsVal / totalPlanned) * 100 : 0;
  const savingsTypeCount = isEnabled('savings') ? new Set(visibleSavings.filter(s => s.type !== 'Emergency Fund').map(s => s.type)).size : 0;

  void { totalVariance, totalPlanned, savingsRate, totalSavings: totalSavingsVal, savingsTypeCount, emergencyFund, totalIncoming, totalActual };

  // Build merged badge list (system + AI-earned), with earned status and details
  const earnedRows = badgesHook.data || [];
  const earnedMap = new Map(earnedRows.map(b => [b.code, b]));
  const systemDefs: BadgeDef[] = SYSTEM_BADGES.map(def => {
    const row = earnedMap.get(def.code);
    return {
      id: def.code,
      label: `${def.icon} ${def.name}`,
      desc: def.description,
      detail: def.description,
      earned: !!row,
      icon: def.icon,
      name: def.name,
    };
  });
  const aiOnly: BadgeDef[] = earnedRows
    .filter(r => !SYSTEM_BADGES.some(s => s.code === r.code))
    .map(r => ({
      id: r.code,
      label: `${r.icon || '🏅'} ${r.name}`,
      desc: r.description || 'Awarded by Ledgrly AI',
      detail: r.description || 'Awarded by Ledgrly AI based on your financial behavior.',
      earned: true,
      icon: r.icon || '🏅',
      name: r.name,
    }));
  const allBadges = [...systemDefs, ...aiOnly];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header
        className="bg-card/90 backdrop-blur-xl border-b border-border/50 px-4 flex items-center justify-between sticky top-0 z-30"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.75rem)', paddingBottom: '0.75rem' }}
      >
        <button onClick={() => navigate('/')} className="flex items-center gap-2.5 hover:opacity-80 transition-all duration-300 active:scale-95">
          <BrandLogo className="w-8 h-8 rounded-lg shadow-sm" />
          <span className="font-bold text-foreground text-lg tracking-tight">Ledgrly</span>
        </button>
        <div className="flex items-center gap-1">
          <DarkToggle />
          <button onClick={() => navigate('/menu')} className="text-muted-foreground hover:text-foreground transition-all p-2 rounded-full hover:bg-muted/60 active:scale-90" aria-label="Menu">
            <Menu className="w-7 h-7" />
          </button>
        </div>
      </header>

      <main className={cn('flex-1 p-4 max-w-2xl mx-auto w-full', hasBottomNav ? 'pb-28' : 'pb-8')}>
        <div key={location.pathname} className="animate-float-up">
          {children}
        </div>
      </main>

      {hasBottomNav && (() => {
        const activeIdx = visibleTabs.findIndex(
          ({ path }) => location.pathname === path || location.pathname.startsWith(`${path}/`),
        );
        return (
          <nav className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none bg-gradient-to-t from-background/85 via-background/35 to-transparent pt-3">
            <div
              className="max-w-lg mx-auto px-3.5"
              style={{ paddingBottom: 'max(0.6rem, env(safe-area-inset-bottom))' }}
            >
              <div className="pointer-events-auto ios-liquid-glass rounded-full p-1.5">
                <div className="relative flex items-center">
                  <div
                    aria-hidden="true"
                    className={cn(
                      'ios-liquid-pill rounded-full absolute top-0 bottom-0 left-0 pointer-events-none',
                      activeIdx >= 0 ? 'opacity-100 scale-100' : 'opacity-0 scale-90',
                    )}
                    style={{
                      width: `${100 / visibleTabs.length}%`,
                      transform: `translateX(${Math.max(0, activeIdx) * 100}%)`,
                    }}
                  />
                  {visibleTabs.map(({ path, label, icon: Icon }, i) => {
                    const active = i === activeIdx;
                    return (
                      <button
                        key={path}
                        onClick={() => navigate(path)}
                        className={cn(
                          'relative z-10 flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[10.5px] leading-tight transition-all duration-200 active:scale-90',
                          active
                            ? 'text-[#065F46] dark:text-[#34D399] font-semibold'
                            : 'text-slate-700/80 dark:text-slate-200/75 hover:text-foreground',
                        )}
                      >
                        <Icon className={cn('w-[19px] h-[19px] transition-transform duration-200', active && 'scale-105 stroke-[2.25]')} />
                        <span className="truncate max-w-full">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </nav>
        );
      })()}

      <BadgesDialog open={badgesOpen} onOpenChange={setBadgesOpen} badges={allBadges} />
      <ClearDataDialog open={clearOpen} onOpenChange={setClearOpen} />
      {features.floatingCalculator && <FloatingCalculator />}
    </div>
  );
};

function DarkToggle() {
  const { theme, toggleTheme } = useAppearance();
  return (
    <button
      onClick={toggleTheme}
      aria-label="Toggle dark mode"
      className="relative w-12 h-7 rounded-full bg-muted/70 hover:bg-muted transition-colors active:scale-95 flex items-center px-1"
    >
      <span
        className={cn(
          'absolute top-0.5 w-6 h-6 rounded-full bg-card shadow-md flex items-center justify-center transition-all duration-300',
          theme === 'dark' ? 'translate-x-5 bg-primary text-primary-foreground' : 'translate-x-0',
        )}
      >
        {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-[#065F46]" />}
      </span>
    </button>
  );
}

export default AppLayout;
