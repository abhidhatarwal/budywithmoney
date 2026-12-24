import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useSalaryBudget, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { recordAction } from '@/lib/actionHistory';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { Card, CardContent } from '@/components/ui/card';
import PageSkeleton from '@/components/PageSkeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Copy, ChevronRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

const SalaryBudgetPage = () => {
  const nav = useNavigate();
  const { month, year, label, cycleStart, cycleEnd, useCycle, salaryDate } = useMonthYear();
  const { data: rowsRaw, isLoading } = useSalaryBudget(month, year);
  const rows = [...(rowsRaw || [])].sort((a, b) => Number(b.planned) - Number(a.planned));
  const { data: transactions } = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const actualMap = useActualByCategory(transactions);
  const { formatAmount } = useCurrency();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [copying, setCopying] = useState(false);

  const openRow = (row: any) => nav(`/budget/${row.id}`);
  const openAdd = () => nav('/budget/new');

  const copyFromLastMonth = async () => {
    if (!user) return;
    setCopying(true);
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const { data: prevRows } = await supabase.from('salary_budget').select('*').eq('month', prevMonth).eq('year', prevYear).eq('user_id', user.id);
    if (!prevRows || prevRows.length === 0) {
      toast.error('No budget found for previous month');
      setCopying(false);
      return;
    }
    // Categories only — DO NOT copy planned amounts. Skip names already present.
    const existingNames = new Set((rows || []).map(r => r.source.trim().toLowerCase()));
    const newRows = prevRows
      .filter(r => !existingNames.has(r.source.trim().toLowerCase()))
      .map((r, i) => ({
        user_id: user.id, source: r.source, planned: 0, sort_order: (rows?.length || 0) + i, month, year,
      }));
    if (newRows.length === 0) {
      toast.info('All categories already exist for this month.');
      setCopying(false);
      return;
    }
    const { data: inserted, error } = await supabase.from('salary_budget').insert(newRows).select();
    if (error) toast.error('Failed to copy categories');
    else {
      if (inserted && inserted.length > 0) {
        recordAction(
          `Copied ${inserted.length} budget ${inserted.length === 1 ? 'category' : 'categories'}`,
          inserted.map(row => ({ kind: 'insert' as const, table: 'salary_budget', row })),
          inserted.map(row => ({ kind: 'delete' as const, table: 'salary_budget', row: { id: row.id } })),
        );
      }
      await queryClient.invalidateQueries({ queryKey: ['salary_budget'] });
      toast.success(`Copied ${newRows.length} categor${newRows.length === 1 ? 'y' : 'ies'} (names only).`);
    }
    setCopying(false);
  };

  const totalPlanned = rows?.reduce((s, r) => s + Number(r.planned), 0) || 0;
  const totalActual = Object.values(actualMap).reduce((s, v) => s + v, 0);

  if (isLoading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Monthly Budget</h1>
          <Badge variant="secondary" className="text-[10px] mt-1">{label}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={copyFromLastMonth} disabled={copying} className="gap-1 rounded-xl">
            <Copy className="w-3 h-3" /><span className="text-xs">Copy Last</span>
          </Button>
          <Button size="sm" onClick={openAdd} className="rounded-xl">
            <Plus className="w-4 h-4 mr-1" /> Add
          </Button>
        </div>
      </div>

      {/* Proper table layout */}
      <Card className="shadow-md overflow-hidden bg-gradient-to-br from-card via-card to-[#10B981]/10 dark:to-[#065F46]/15 rounded-2xl">
        <CardContent className="p-0">
          {/* Table header */}
          <div className="grid grid-cols-12 gap-2 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-primary/5 border-b border-border/60">
            <div className="col-span-5">Category</div>
            <div className="col-span-2 text-right">Budget</div>
            <div className="col-span-2 text-right">Spent</div>
            <div className="col-span-2 text-right">Variance</div>
            <div className="col-span-1 text-right"></div>
          </div>

          <div className="divide-y divide-border/60">
            {rows?.map(row => {
              const planned = Number(row.planned);
              const actual = actualMap[row.source] || 0;
              const variance = planned - actual;
              const pct = planned > 0 ? Math.min(100, (actual / planned) * 100) : (actual > 0 ? 100 : 0);
              const over = actual > planned && (planned > 0 || actual > 0);
              const warn = !over && pct >= 80;
              return (
                <button
                  key={row.id}
                  onClick={() => openRow(row)}
                  className="w-full px-3 py-3 hover:bg-primary/5 transition-all duration-200 active:scale-[0.99] text-left space-y-1.5"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{row.source}</p>
                    </div>
                    <div className="col-span-2 text-right text-sm font-medium text-foreground tabular-nums">{formatAmount(planned)}</div>
                    <div className="col-span-2 text-right text-sm font-medium text-foreground tabular-nums">{formatAmount(actual)}</div>
                    <div className={`col-span-2 text-right text-sm font-semibold tabular-nums ${variance < 0 ? 'text-destructive' : 'text-emerald-500'}`}>{formatAmount(variance)}</div>
                    <div className="col-span-1 flex justify-end"><ChevronRight className="w-4 h-4 text-muted-foreground" /></div>
                  </div>
                  {(planned > 0 || actual > 0) && (
                    <div className="h-1.5 w-full rounded-full bg-muted/70 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          over ? 'bg-destructive' : warn ? 'bg-amber-500' : 'bg-[#10B981]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Totals row */}
          <div className="grid grid-cols-12 gap-2 px-3 py-3 bg-primary/10 border-t border-border/60 text-sm font-bold tabular-nums">
            <div className="col-span-5 text-foreground">Total</div>
            <div className="col-span-2 text-right text-foreground">{formatAmount(totalPlanned)}</div>
            <div className="col-span-2 text-right text-foreground">{formatAmount(totalActual)}</div>
            <div className={`col-span-2 text-right ${totalPlanned - totalActual < 0 ? 'text-destructive' : 'text-emerald-500'}`}>{formatAmount(totalPlanned - totalActual)}</div>
            <div className="col-span-1"></div>
          </div>
        </CardContent>
      </Card>

      <BudgetCalendar
        month={month}
        year={year}
        cycleStart={useCycle && salaryDate ? cycleStart : undefined}
        cycleEnd={useCycle && salaryDate ? cycleEnd : undefined}
        categories={(rows || []).map(r => r.source)}
        transactions={transactions || []}
      />
    </div>
  );
};

// ---------- Budget Calendar ----------
const CAT_COLORS = [
  'bg-[#065F46]', 'bg-[#10B981]', 'bg-[#34D399]', 'bg-emerald-700',
  'bg-emerald-500', 'bg-teal-600', 'bg-emerald-400', 'bg-teal-500',
  'bg-emerald-800', 'bg-emerald-300', 'bg-teal-700', 'bg-teal-400',
];

function BudgetCalendar({ month, year, cycleStart, cycleEnd, categories, transactions }: {
  month: number; year: number; cycleStart?: Date; cycleEnd?: Date;
  categories: string[]; transactions: any[];
}) {
  const [filter, setFilter] = useState<string>('all');
  const colorMap = new Map<string, string>();
  categories.forEach((c, i) => colorMap.set(c, CAT_COLORS[i % CAT_COLORS.length]));

  // Build map: date -> { category -> sum }
  const byDate = new Map<string, Record<string, number>>();
  transactions.forEach(t => {
    if (filter !== 'all' && t.category_name !== filter) return;
    const d = t.date;
    if (!byDate.has(d)) byDate.set(d, {});
    const m = byDate.get(d)!;
    m[t.category_name] = (m[t.category_name] || 0) + Number(t.amount);
  });

  // Determine cells to render
  const start = cycleStart || new Date(year, month - 1, 1);
  const end = cycleEnd || new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
  const days: Date[] = [];
  const cur = new Date(start);
  while (cur < end) { days.push(new Date(cur)); cur.setDate(cur.getDate() + 1); }

  // Leading empty cells (align to weekday — week starts Mon)
  const firstDow = (days[0]?.getDay() + 6) % 7; // 0=Mon
  const leading = Array.from({ length: firstDow }, () => null);

  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dominant = (rec: Record<string, number>) => {
    let best: string | null = null; let max = 0;
    Object.entries(rec).forEach(([k, v]) => { if (v > max) { max = v; best = k; } });
    return best;
  };

  return (
    <Card className="border-0 shadow-md bg-gradient-to-br from-card to-[#10B981]/10 dark:to-[#065F46]/15 rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold text-foreground">Spending Calendar</h2>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="text-xs h-8 rounded-lg border border-border bg-background px-2 max-w-[55%] truncate"
          >
            <option value="all">All Categories</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-7 gap-1 text-[10px] text-muted-foreground text-center font-semibold">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {leading.map((_, i) => <div key={`l${i}`} />)}
          {days.map(d => {
            const key = fmt(d);
            const rec = byDate.get(key);
            const cats = rec ? Object.keys(rec) : [];
            const dom = rec ? dominant(rec) : null;
            const baseColor = dom ? colorMap.get(dom) || 'bg-muted' : 'bg-muted/30';
            return (
              <div key={key} className="aspect-square rounded-lg relative overflow-hidden border border-border/30">
                <div className={`absolute inset-0 ${baseColor} ${dom ? 'opacity-70' : 'opacity-20'}`} />
                <div className="relative z-10 flex flex-col items-center justify-center h-full">
                  <span className="text-[10px] font-bold text-foreground">{d.getDate()}</span>
                  {cats.length > 1 && (
                    <div className="flex gap-0.5 mt-0.5">
                      {cats.slice(0, 3).map(c => (
                        <span key={c} className={`w-1 h-1 rounded-full ${colorMap.get(c) || 'bg-muted'}`} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/40">
            {categories.map(c => (
              <div key={c} className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <span className={`w-2.5 h-2.5 rounded-sm ${colorMap.get(c)}`} />
                <span className="truncate max-w-[80px]">{c}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default SalaryBudgetPage;
