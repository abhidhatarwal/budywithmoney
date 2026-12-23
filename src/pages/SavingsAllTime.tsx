import { useMemo } from 'react';
import { useAllSavings } from '@/hooks/useSavings';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import DetailPageShell from '@/components/DetailPageShell';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function SavingsAllTime() {
  const { data } = useAllSavings();
  const { formatAmount } = useCurrency();
  const { project, isAnyOn } = useCurrentValue();
  const { filterVisible } = useInvestmentPrefs();
  const visibleData = useMemo(() => filterVisible(data), [filterVisible, data]);
  const cvOn = isAnyOn(visibleData.map(s => s.type));

  const byMonth = useMemo(() => {
    const map: Record<string, { year: number; month: number; total: number; original: number; count: number }> = {};
    visibleData.filter(s => s.type !== 'Emergency Fund').forEach(s => {
      const k = `${s.year}-${String(s.month).padStart(2, '0')}`;
      if (!map[k]) map[k] = { year: s.year, month: s.month, total: 0, original: 0, count: 0 };
      const amt = Number(s.amount_invested);
      map[k].original += amt;
      map[k].total += project(amt, s.month, s.year, s.type);
      map[k].count += 1;
    });
    return Object.entries(map).map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.year - a.year) || (b.month - a.month));
  }, [visibleData, project]);

  const grand = byMonth.reduce((s, r) => s + r.total, 0);
  const grandOriginal = byMonth.reduce((s, r) => s + r.original, 0);

  return (
    <DetailPageShell title="All Time Savings" closeTo="/savings">
      <div className="rounded-2xl bg-gradient-to-br from-[#065F46]/12 to-[#34D399]/15 p-4 border border-border/40 text-center">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{cvOn ? 'Current Value · per-category rates' : 'Grand Total Saved (All Months)'}</p>
        <p className="text-3xl font-bold text-[#065F46] dark:text-[#34D399] mt-1">{formatAmount(grand)}</p>
        {cvOn && grandOriginal !== grand && <p className="text-[11px] text-muted-foreground mt-1">Original invested: {formatAmount(grandOriginal)}</p>}
      </div>
      <div className="rounded-2xl bg-card border border-border/40 overflow-hidden">
        <div className="grid grid-cols-12 gap-2 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/40 bg-muted/30">
          <div className="col-span-7">Month</div>
          <div className="col-span-2 text-right">Entries</div>
          <div className="col-span-3 text-right">{cvOn ? 'Current' : 'Total'}</div>
        </div>
        {byMonth.length === 0 ? (
          <p className="p-6 text-center text-muted-foreground text-sm">No savings yet.</p>
        ) : (
          <div className="divide-y divide-border/40">
            {byMonth.map(m => (
              <div key={m.k} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm">
                <div className="col-span-7 text-foreground">{MONTHS[m.month - 1]} {m.year}</div>
                <div className="col-span-2 text-right text-muted-foreground">{m.count}</div>
                <div className="col-span-3 text-right">
                  <div className="font-semibold text-foreground">{formatAmount(m.total)}</div>
                  {cvOn && m.original !== m.total && <div className="text-[10px] text-muted-foreground">Original: {formatAmount(m.original)}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DetailPageShell>
  );
}
