import { useState } from 'react';
import { useSavings } from '@/hooks/useSavings';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import DetailPageShell from '@/components/DetailPageShell';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Trash2 } from 'lucide-react';

export default function SavingsThisMonth() {
  const { month, year, label } = useMonthYear();
  const { data, remove } = useSavings(month, year);
  const { formatAmount } = useCurrency();
  const { filterVisible } = useInvestmentPrefs();
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const rows = filterVisible(data).filter(s => s.type !== 'Emergency Fund');
  const total = rows.reduce((s, r) => s + Number(r.amount_invested), 0);

  return (
    <DetailPageShell title={`This Month — ${label}`} closeTo="/savings">
      <div className="rounded-2xl bg-gradient-to-br from-teal-500/10 to-emerald-500/10 p-4 border border-border/40 text-center">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total Saved This Month</p>
        <p className="text-3xl font-bold text-teal-600 mt-1">{formatAmount(total)}</p>
      </div>
      <div className="rounded-2xl bg-card border border-border/40 overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-6 text-center text-muted-foreground text-sm">No savings this month yet.</p>
        ) : (
          <div className="divide-y divide-border/40">
            {rows.map(s => (
              <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{s.name}</p>
                  <p className="text-[11px] text-muted-foreground">{s.type}{s.notes ? ` · ${s.notes}` : ''}</p>
                </div>
                <p className="text-sm font-semibold">{formatAmount(Number(s.amount_invested))}</p>
                <button onClick={() => setDeleteId(s.id)} className="text-muted-foreground hover:text-destructive p-1 active:scale-90 transition">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(v) => { if (!v) setDeleteId(null); }}
        title="Delete savings entry?"
        description="This removes the entry from this month's savings."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteId) remove.mutate(deleteId);
          setDeleteId(null);
        }}
      />
    </DetailPageShell>
  );
}
