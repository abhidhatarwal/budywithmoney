import { useMemo } from 'react';
import { useAllSavings } from '@/hooks/useSavings';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import DetailPageShell from '@/components/DetailPageShell';
import { PiggyBank } from 'lucide-react';

const TYPE_COLORS: Record<string, string> = {
  PF: 'from-[#065F46] to-[#10B981]',
  SIP: 'from-[#10B981] to-[#34D399]',
  Stocks: 'from-[#047857] to-[#10B981]',
  'Mutual Funds': 'from-[#065F46] to-[#34D399]',
  FD: 'from-[#059669] to-[#34D399]',
  Crypto: 'from-[#10B981] to-[#065F46]',
  'Emergency Fund': 'from-[#065F46] to-[#047857]',
  Other: 'from-[#34D399] to-[#10B981]',
};

export default function Investments() {
  const { data } = useAllSavings();
  const { formatAmount } = useCurrency();
  const { project, isAnyOn } = useCurrentValue();
  const { filterVisible } = useInvestmentPrefs();
  const visible = useMemo(() => filterVisible(data), [filterVisible, data]);
  const cvOn = isAnyOn(visible.map(s => s.type));

  const byType = useMemo(() => {
    const map: Record<string, { type: string; total: number; original: number }> = {};
    visible.forEach(s => {
      if (!map[s.type]) map[s.type] = { type: s.type, total: 0, original: 0 };
      const amt = Number(s.amount_invested);
      map[s.type].original += amt;
      map[s.type].total += project(amt, s.month, s.year, s.type);
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [visible, project]);

  const grand = byType.reduce((s, r) => s + r.total, 0);
  const grandOriginal = byType.reduce((s, r) => s + r.original, 0);

  return (
    <DetailPageShell title="Investments" closeTo="/">
      <div className="rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-card to-[#34D399]/15 p-5 border border-border/40 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#10B981]/20 flex items-center justify-center mx-auto mb-2">
          <PiggyBank className="w-6 h-6 text-[#10B981]" />
        </div>
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{cvOn ? 'Total Investments · Current Value' : 'Total Investments'}</p>
        <p className="text-3xl font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent mt-1">{formatAmount(grand)}</p>
        {cvOn && grandOriginal !== grand && <p className="text-[11px] text-muted-foreground mt-1">Original invested: {formatAmount(grandOriginal)}</p>}
      </div>

      <div className="rounded-2xl bg-card border border-border/40 overflow-hidden">
        <div className="grid grid-cols-12 gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/40 bg-muted/30">
          <div className="col-span-7">Category</div>
          <div className="col-span-5 text-right">{cvOn ? 'Current' : 'Total'}</div>
        </div>
        {byType.length === 0 ? (
          <p className="p-6 text-center text-muted-foreground text-sm">No investments yet.</p>
        ) : (
          <div className="divide-y divide-border/40">
            {byType.map(r => (
              <div key={r.type} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm items-center">
                <div className="col-span-7 flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${TYPE_COLORS[r.type] || TYPE_COLORS.Other}`} />
                  <span className="text-foreground font-medium truncate">{r.type}</span>
                </div>
                <div className="col-span-5 text-right">
                  <div className="font-semibold text-foreground">{formatAmount(r.total)}</div>
                  {cvOn && r.original !== r.total && <div className="text-[10px] text-muted-foreground">Original: {formatAmount(r.original)}</div>}
                </div>
              </div>
            ))}
            <div className="grid grid-cols-12 gap-2 px-4 py-3 bg-teal-500/10 font-bold text-sm">
              <div className="col-span-7 text-foreground">Grand Total</div>
              <div className="col-span-5 text-right">
                <div className="text-teal-600">{formatAmount(grand)}</div>
                {cvOn && grandOriginal !== grand && <div className="text-[10px] font-normal text-muted-foreground">Original: {formatAmount(grandOriginal)}</div>}
              </div>
            </div>
          </div>
        )}
      </div>
    </DetailPageShell>
  );
}
