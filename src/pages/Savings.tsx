import { useNavigate } from 'react-router-dom';
import { useAllSavings, collectSavingsTypes } from '@/hooks/useSavings';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { Badge } from '@/components/ui/badge';
import CurrentValueDropdown from '@/components/CurrentValueDropdown';
import { useMemo } from 'react';
import { Briefcase, ChevronRight, TrendingUp, Calculator, Flame, Scale } from 'lucide-react';
import EmergencyFundCard from '@/components/EmergencyFundCard';
import ThisMonthSavedCard from '@/components/ThisMonthSavedCard';

export default function SavingsPage() {
  const nav = useNavigate();
  const { month, year, label } = useMonthYear();
  const { data: allSavings } = useAllSavings();
  const { formatAmount } = useCurrency();
  const { features } = useBetaFeatures();
  const { project, isAnyOn } = useCurrentValue();
  const { filterVisible, isHidden } = useInvestmentPrefs();

  const visibleAllSavings = useMemo(() => filterVisible(allSavings), [filterVisible, allSavings]);
  const cvTypes = useMemo(() => {
    const list = collectSavingsTypes(visibleAllSavings);
    if (!isHidden('Emergency Fund')) list.push('Emergency Fund');
    return list;
  }, [visibleAllSavings, isHidden]);

  const allTimeTotal = visibleAllSavings
    .reduce((s, r) => s + project(Number(r.amount_invested), r.month, r.year, r.type), 0);

  return (
    <div className="space-y-4 animate-float-up">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Savings</h1>
          <Badge variant="secondary" className="text-[10px] mt-1">{label}</Badge>
        </div>
        <CurrentValueDropdown types={cvTypes} />
      </div>

      {/* Portfolio big card */}
      {features.portfolio && (
        <button
          onClick={() => nav('/portfolio')}
          className="w-full text-left rounded-3xl border border-border/50 dark:border-white/[0.07] shadow-lg p-5 bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15 dark:from-[#065F46]/30 dark:to-[#10B981]/20 active:scale-[0.98] transition"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow-md">
                <Briefcase className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Portfolio</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground" />
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <p className="text-3xl font-extrabold tabular-nums bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">{formatAmount(allTimeTotal)}</p>
              {isAnyOn(cvTypes) && <p className="text-[10px] text-muted-foreground mt-1">Current value</p>}
            </div>
            <TrendingUp className="w-6 h-6 text-[#10B981]" />
          </div>
        </button>
      )}

      {/* Net Worth & Big Spendings compact side-by-side cards */}
      <div className={`grid ${features.bigSpendings ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
        <button
          onClick={() => nav('/net-worth')}
          className="text-left rounded-2xl border border-border/50 dark:border-white/[0.07] shadow-sm p-3.5 bg-gradient-to-br from-[#10B981]/15 via-[#34D399]/12 to-[#065F46]/15 dark:from-[#065F46]/30 dark:to-[#10B981]/20 active:scale-[0.98] transition flex items-center justify-between gap-2 min-w-0"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow-sm shrink-0">
              <Scale className="w-4 h-4 text-white" />
            </div>
            <p className="text-xs font-bold text-foreground truncate">Net Worth</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>

        {features.bigSpendings && (
          <button
            onClick={() => nav('/big-spendings')}
            className="text-left rounded-2xl border border-border/50 dark:border-white/[0.07] shadow-sm p-3.5 bg-gradient-to-br from-[#065F46]/12 via-[#10B981]/10 to-[#34D399]/15 dark:from-[#065F46]/30 dark:to-[#10B981]/20 active:scale-[0.98] transition flex items-center justify-between gap-2 min-w-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#065F46] to-[#34D399] flex items-center justify-center shadow-sm shrink-0">
                <Flame className="w-4 h-4 text-white" />
              </div>
              <p className="text-xs font-bold text-foreground truncate">Big Spendings</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>
        )}
      </div>

      {/* Calculators big card */}
      {features.calculators && (
        <button
          onClick={() => nav('/calculators')}
          className="w-full text-left rounded-3xl border border-border/50 dark:border-white/[0.07] shadow-lg p-5 bg-gradient-to-br from-[#10B981]/12 via-[#34D399]/12 to-[#065F46]/15 dark:from-[#065F46]/30 dark:to-[#10B981]/20 active:scale-[0.98] transition"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#10B981] to-[#34D399] flex items-center justify-center shadow-md">
                <Calculator className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Calculators</p>
                <p className="text-xs text-muted-foreground">SIP · SWP · Lump Sum · Future · Tax · Loan</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground" />
          </div>
        </button>
      )}

      <ThisMonthSavedCard month={month} year={year} />

      <EmergencyFundCard month={month} year={year} />
    </div>
  );
}
