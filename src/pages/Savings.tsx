import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Calculator, ChevronRight, Flame, Scale } from 'lucide-react';
import { useAllSavings, collectSavingsTypes } from '@/hooks/useSavings';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { Card, CardContent } from '@/components/ui/card';
import CurrentValueDropdown from '@/components/CurrentValueDropdown';
import MonthYearSelector from '@/components/MonthYearSelector';
import EmergencyFundCard from '@/components/EmergencyFundCard';
import ThisMonthSavedCard from '@/components/ThisMonthSavedCard';

const MIX_COLORS = ['#065F46', '#047857', '#059669', '#10B981', '#34D399'];

export default function SavingsPage() {
  const nav = useNavigate();
  const { month, year, label, setMonth, setYear } = useMonthYear();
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

  const { allTimeTotal, origTotal, portfolioMix } = useMemo(() => {
    let currSum = 0;
    let origSum = 0;
    const byType = new Map<string, number>();

    for (const r of visibleAllSavings) {
      const orig = Number(r.amount_invested);
      const curr = project(orig, r.month, r.year, r.type);
      origSum += orig;
      currSum += curr;
      byType.set(r.type, (byType.get(r.type) || 0) + curr);
    }

    const sorted = [...byType.entries()]
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value }));

    const mix =
      sorted.length <= 5
        ? sorted
        : [
            ...sorted.slice(0, 4),
            { name: 'Others', value: sorted.slice(4).reduce((s, item) => s + item.value, 0) },
          ];

    return { allTimeTotal: currSum, origTotal: origSum, portfolioMix: mix };
  }, [visibleAllSavings, project]);

  const cvOn = isAnyOn(cvTypes);
  const gain = allTimeTotal - origTotal;
  const showGain = cvOn && origTotal > 0 && Math.abs(gain) > 0.005;
  const gainPct = showGain ? (gain / origTotal) * 100 : 0;

  const toolShortcuts = [
    {
      label: 'Net Worth',
      path: '/net-worth',
      icon: Scale,
      iconBg: 'from-[#065F46] to-[#10B981]',
    },
    ...(features.bigSpendings
      ? [
          {
            label: 'Big Spendings',
            path: '/big-spendings',
            icon: Flame,
            iconBg: 'from-[#065F46] to-[#34D399]',
          },
        ]
      : []),
    ...(features.calculators
      ? [
          {
            label: 'Calculators',
            path: '/calculators',
            icon: Calculator,
            iconBg: 'from-[#10B981] to-[#34D399]',
          },
        ]
      : []),
  ];

  const toolsGridClass =
    toolShortcuts.length >= 3
      ? 'grid-cols-3'
      : toolShortcuts.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-1';

  return (
    <div className="space-y-4 animate-float-up">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-[#065F46] via-[#10B981] to-[#34D399] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">
            Savings
          </h1>
          <p className="text-[11px] font-medium text-muted-foreground mt-0.5 truncate">{label}</p>
        </div>
        <MonthYearSelector
          month={month}
          year={year}
          onMonthChange={setMonth}
          onYearChange={setYear}
        />
      </div>

      {/* Portfolio Wealth Vault Hero */}
      {features.portfolio ? (
        <Card className="rounded-3xl border border-[#10B981]/20 shadow-md overflow-hidden bg-gradient-to-br from-[#065F46]/14 via-card to-[#34D399]/16 dark:from-[#065F46]/35 dark:via-card dark:to-[#10B981]/15">
          <CardContent className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => nav('/portfolio')}
                className="flex items-center gap-2.5 min-w-0 group text-left active:scale-[0.98] transition"
              >
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow-sm shrink-0">
                  <Briefcase className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground group-hover:text-foreground transition">
                      Portfolio
                    </p>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:translate-x-0.5 transition" />
                  </div>
                  {cvOn && (
                    <p className="text-[10px] font-semibold text-[#065F46] dark:text-[#34D399]">
                      Estimated Value
                    </p>
                  )}
                </div>
              </button>

              <CurrentValueDropdown types={cvTypes} />
            </div>

            <button
              type="button"
              onClick={() => nav('/portfolio')}
              className="w-full text-left space-y-3 group active:scale-[0.99] transition"
            >
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <p className="text-[30px] sm:text-3xl font-extrabold tracking-tight tabular-nums bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">
                  {formatAmount(allTimeTotal)}
                </p>
                {showGain && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                      gain >= 0
                        ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {gain >= 0 ? '+' : ''}
                    {formatAmount(gain)} ({gain >= 0 ? '+' : ''}
                    {gainPct.toFixed(1)}%)
                  </span>
                )}
              </div>

              {allTimeTotal > 0 && portfolioMix.length > 0 && (
                <div className="space-y-2">
                  <div className="h-2.5 w-full rounded-full bg-background/60 dark:bg-black/25 p-0.5 flex gap-0.5 overflow-hidden ring-1 ring-border/30">
                    {portfolioMix.map((seg, idx) => {
                      const pct = Math.max(2, (seg.value / allTimeTotal) * 100);
                      return (
                        <div
                          key={seg.name}
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: MIX_COLORS[idx % MIX_COLORS.length],
                          }}
                        />
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {portfolioMix.map((seg, idx) => (
                      <span
                        key={seg.name}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: MIX_COLORS[idx % MIX_COLORS.length] }}
                        />
                        <span className="truncate max-w-[92px] font-medium text-foreground/85">
                          {seg.name}
                        </span>
                        <span className="tabular-nums text-[10px]">
                          {((seg.value / allTimeTotal) * 100).toFixed(0)}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex justify-end">
          <CurrentValueDropdown types={cvTypes} />
        </div>
      )}

      {/* Compact Tools Strip: Net Worth · Big Spendings · Calculators */}
      <div className={`grid ${toolsGridClass} gap-2.5`}>
        {toolShortcuts.map(({ label: toolLabel, path, icon: Icon, iconBg }) => (
          <button
            key={path}
            type="button"
            onClick={() => nav(path)}
            className="text-left rounded-2xl border border-border/50 dark:border-white/[0.07] bg-card p-3 shadow-sm hover:shadow-md hover:border-[#10B981]/35 active:scale-[0.98] transition flex flex-col justify-between gap-2.5 min-w-0"
          >
            <div className="flex items-center justify-between gap-1">
              <div
                className={`w-8 h-8 rounded-xl bg-gradient-to-br ${iconBg} flex items-center justify-center shadow-sm shrink-0`}
              >
                <Icon className="w-4 h-4 text-white" />
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            </div>
            <p className="text-xs font-bold text-foreground truncate">{toolLabel}</p>
          </button>
        ))}
      </div>

      {/* Buckets */}
      <ThisMonthSavedCard month={month} year={year} />
      <EmergencyFundCard month={month} year={year} />
    </div>
  );
}
