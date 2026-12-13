

import { useMonthYear } from '@/contexts/MonthYearContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { Wallet, ArrowDownCircle, ArrowUpCircle, PiggyBank, Menu, Moon, Sun } from 'lucide-react';
import ClearDataDialog from '@/components/ClearDataDialog';
import { cn } from '@/lib/utils';
import { useSalaryBudget, useIncoming, useOutgoing, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { useSavings, useAllSavings } from '@/hooks/useSavings';
import { useBadges, SYSTEM_BADGES } from '@/hooks/useBadges';
import { useSwipeNavigation } from '@/hooks/useSwipeNavigation';
import { useAppearance } from '@/contexts/AppearanceContext';
import { useState, useEffect } from 'react';
import BadgesDialog, { type BadgeDef } from '@/components/BadgesDialog';
import FloatingCalculator from '@/components/FloatingCalculator';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { usePageAccess } from '@/contexts/PageAccessContext';

const tabs = [
  { key: 'savings', path: '/savings', label: 'Save', icon: PiggyBank },
  { key: 'incoming', path: '/incoming', label: 'In', icon: ArrowDownCircle },
  { key: 'outgoing', path: '/outgoing', label: 'Out', icon: ArrowUpCircle },
] as const;

const SYSTEM_BADGE_CHECKS: Record<string, (ctx: any) => boolean> = {
  good_budgeter: ctx => ctx.totalVariance >= 0 && ctx.totalPlanned > 0,
  great_saver: ctx => ctx.savingsRate >= 20,
  super_saver: ctx => ctx.savingsRate >= 30,
  investor: ctx => ctx.totalSavings > 0,
  diversified: ctx => ctx.savingsTypeCount >= 3,
  emergency_ready: ctx => ctx.emergencyFund > 0,
  income_tracker: ctx => ctx.totalIncoming > 0,
  frugal: ctx => ctx.totalIncoming > 0 && (ctx.totalActual / ctx.totalIncoming) < 0.7,
};

const AppLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { month, year, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { isEnabled } = usePageAccess();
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

  const visibleTabs = tabs.filter(({ key }) => isEnabled(key));
  const hasBottomNav = visibleTabs.length > 0;
  const totalPlanned = isEnabled('budget') ? budget.data?.reduce((s, r) => s + Number(r.planned), 0) || 0 : 0;
  const totalActual = isEnabled('budget') && isEnabled('transactions') ? Object.values(actualMap).reduce((s, v) => s + v, 0) : 0;
  const totalIncoming = isEnabled('incoming') ? incoming.data?.reduce((s, r) => s + Number(r.amount), 0) || 0 : 0;
  const totalSavingsVal = isEnabled('savings') ? savings.data?.filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0) || 0 : 0;
  const emergencyFund = isEnabled('savings') ? allSavings.data?.filter(s => s.type === 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0) || 0 : 0;
  const totalVariance = isEnabled('budget') && isEnabled('transactions')
    ? budget.data?.reduce((s, r) => s + (Number(r.planned) - (actualMap[r.source] || 0)), 0) || 0
    : 0;
  const savingsRate = totalPlanned > 0 ? (totalSavingsVal / totalPlanned) * 100 : 0;
  const savingsTypeCount = isEnabled('savings') ? new Set(savings.data?.filter(s => s.type !== 'Emergency Fund').map(s => s.type)).size : 0;

  const badgeCtx = { totalVariance, totalPlanned, savingsRate, totalSavings: totalSavingsVal, savingsTypeCount, emergencyFund, totalIncoming, totalActual };

  // Buddy awards milestones in chat; do not automatically recreate removed badges.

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
      desc: r.description || 'Awarded by Buddy AI',
      detail: r.description || 'Awarded by Buddy AI based on your financial behavior.',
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
        <button onClick={() => navigate('/')} className="flex items-center gap-2 hover:opacity-80 transition-all duration-300 active:scale-95">
          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
            <Wallet className="w-4 h-4 text-primary" />
          </div>
          <span className="font-bold text-foreground text-lg hidden sm:inline">Buddy with Money</span>
          <span className="font-bold text-foreground text-base sm:hidden">BWM</span>
        </button>
        <div className="flex items-center gap-1">
          <DarkToggle />
          <button onClick={() => navigate('/menu')} className="text-muted-foreground hover:text-foreground transition-all p-2 rounded-full hover:bg-muted/60 active:scale-90" aria-label="Menu">
            <Menu className="w-7 h-7" />
          </button>
        </div>
      </header>

      <main className={cn('flex-1 p-4 max-w-4xl mx-auto w-full', hasBottomNav ? 'pb-24' : 'pb-8')}>
        <div key={location.pathname} className="animate-float-up">
          {children}
        </div>
      </main>

      {hasBottomNav && (
        <nav className="fixed bottom-0 left-0 right-0 z-30">
          <div className="bg-card/80 backdrop-blur-xl border-t border-border/50" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
            <div className="flex justify-around items-center max-w-lg mx-auto py-1">
              {visibleTabs.map(({ path, label, icon: Icon }) => {
                const active = location.pathname === path;
                return (
                  <button
                    key={path}
                    onClick={() => navigate(path)}
                    className={cn(
                      'flex flex-col items-center justify-center gap-0.5 py-2 w-16 text-xs transition-all duration-300 ease-out relative',
                      active ? 'text-primary scale-110' : 'text-muted-foreground hover:text-foreground active:scale-95'
                    )}
                  >
                    {active && (
                      <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-1 bg-primary rounded-full transition-all duration-300" />
                    )}
                    <Icon className="w-5 h-5 transition-all duration-300" />
                    <span className="font-medium">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      )}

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
        {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
      </span>
    </button>
  );
}

export default AppLayout;
