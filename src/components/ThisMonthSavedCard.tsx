import { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PiggyBank, Plus, Minus, Pencil, Trash2, History, Save, X } from 'lucide-react';
import DatePickerField from '@/components/DatePickerField';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { collectSavingsTypes, addCustomSavingsType, type Savings } from '@/hooks/useSavings';
import { recordAction } from '@/lib/actionHistory';
import { toast } from 'sonner';

interface Props {
  month: number;
  year: number;
}

const SLICE_COLORS = ['#065F46', '#059669', '#10B981', '#34D399'];

export default function ThisMonthSavedCard({ month, year }: Props) {
  const { user } = useAuth();
  const { formatAmount, currency } = useCurrency();
  const qc = useQueryClient();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Savings | null>(null);
  const [mode, setMode] = useState<'add' | 'withdraw'>('add');
  const [form, setForm] = useState({
    type: 'SIP',
    customName: '',
    name: '',
    amount: '',
    notes: '',
    date: new Date().toISOString().split('T')[0],
  });

  const { data: entries } = useQuery({
    queryKey: ['savings_non_emergency', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('savings')
        .select('*')
        .neq('type', 'Emergency Fund')
        .order('year', { ascending: false })
        .order('month', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Savings[];
    },
    enabled: !!user,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['savings'] });
    qc.invalidateQueries({ queryKey: ['savings_all'] });
    qc.invalidateQueries({ queryKey: ['savings_non_emergency'] });
  };

  const upsert = useMutation({
    mutationFn: async (row: {
      id?: string;
      type: string;
      name: string;
      amount: number;
      notes: string;
      date: string;
    }) => {
      const d = new Date(row.date);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      if (row.id) {
        const prev = editing;
        const set = {
          type: row.type,
          name: row.name,
          amount_invested: row.amount,
          notes: row.notes || null,
          month: m,
          year: y,
        };
        const { error } = await supabase.from('savings').update(set).eq('id', row.id);
        if (error) throw error;
        if (prev) {
          recordAction(
            `Edited savings · ${prev.name}`,
            { kind: 'update', table: 'savings', id: row.id, set, prev },
            { kind: 'update', table: 'savings', id: row.id, set: prev, prev: set },
          );
        }
      } else {
        const { data: ins, error } = await supabase
          .from('savings')
          .insert({
            user_id: user!.id,
            type: row.type,
            name: row.name,
            month: m,
            year: y,
            amount_invested: row.amount,
            current_value: 0,
            notes: row.notes || null,
            sort_order: 0,
          })
          .select()
          .single();
        if (error) throw error;
        recordAction(
          `Added savings · ${row.name}`,
          { kind: 'insert', table: 'savings', row: ins },
          { kind: 'delete', table: 'savings', row: { id: ins.id } },
        );
      }
    },
    onSuccess: () => {
      invalidate();
      toast.success(editing ? 'Updated' : mode === 'add' ? 'Savings added' : 'Withdrawal recorded');
      resetForm();
    },
    onError: (e: Error) => toast.error(e.message || 'Failed'),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = (entries || []).find((e) => e.id === id);
      const { error } = await supabase.from('savings').delete().eq('id', id);
      if (error) throw error;
      if (prev) {
        recordAction(
          `Deleted savings · ${prev.name}`,
          { kind: 'delete', table: 'savings', row: prev },
          { kind: 'insert', table: 'savings', row: prev },
        );
      }
    },
    onSuccess: () => {
      invalidate();
      toast.success('Deleted');
    },
  });

  const { project, isAnyOn, getCat } = useCurrentValue();
  const { filterVisible } = useInvestmentPrefs();
  const visibleEntries = useMemo(() => filterVisible(entries), [filterVisible, entries]);
  const entryTypes = useMemo(() => [...new Set(visibleEntries.map((e) => e.type))], [visibleEntries]);
  const cvOn = isAnyOn(entryTypes);
  const cvRates = useMemo(
    () => [...new Set(entryTypes.filter((t) => getCat(t).enabled).map((t) => getCat(t).rate))],
    [entryTypes, getCat],
  );

  const { thisMonth, monthCount, monthBreakdown } = useMemo(() => {
    const cur = visibleEntries.filter((e) => e.month === month && e.year === year);
    let total = 0;
    const byType = new Map<string, number>();
    for (const e of cur) {
      const val = project(Number(e.amount_invested), e.month, e.year, e.type);
      total += val;
      byType.set(e.type, (byType.get(e.type) || 0) + val);
    }
    const breakdown = [...byType.entries()]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([type, value]) => ({ type, value }));
    return { thisMonth: total, monthCount: cur.length, monthBreakdown: breakdown };
  }, [visibleEntries, month, year, project]);

  const typeOptions = useMemo(() => collectSavingsTypes(entries), [entries]);

  const resetForm = () => {
    setForm({
      type: 'SIP',
      customName: '',
      name: '',
      amount: '',
      notes: '',
      date: new Date().toISOString().split('T')[0],
    });
    setEditing(null);
    setFormOpen(false);
  };

  const openAdd = () => {
    setMode('add');
    setEditing(null);
    setForm({
      type: 'SIP',
      customName: '',
      name: '',
      amount: '',
      notes: '',
      date: new Date().toISOString().split('T')[0],
    });
    setFormOpen(true);
  };

  const openWithdraw = () => {
    setMode('withdraw');
    setEditing(null);
    setForm({
      type: 'SIP',
      customName: '',
      name: 'Withdrawal',
      amount: '',
      notes: '',
      date: new Date().toISOString().split('T')[0],
    });
    setFormOpen(true);
  };

  const openEdit = (e: Savings) => {
    setEditing(e);
    const amt = Number(e.amount_invested);
    setMode(amt < 0 ? 'withdraw' : 'add');
    setForm({
      type: e.type,
      customName: '',
      name: e.name,
      amount: String(Math.abs(amt)),
      notes: e.notes || '',
      date: `${e.year}-${String(e.month).padStart(2, '0')}-15`,
    });
    setFormOpen(true);
  };

  const handleSave = () => {
    const raw = Number(form.amount);
    if (!raw || raw <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    if (!form.name.trim()) {
      toast.error('Enter a name');
      return;
    }
    let type = form.type;
    if (type === 'Other') {
      const custom = form.customName.trim();
      if (!custom) {
        toast.error('Enter a category name for Other');
        return;
      }
      addCustomSavingsType(custom, user?.id);
      type = custom;
    }
    const signed = mode === 'withdraw' ? -raw : raw;
    upsert.mutate({
      id: editing?.id,
      type,
      name: form.name.trim(),
      amount: signed,
      notes: form.notes,
      date: form.date,
    });
  };

  return (
    <>
      <Card className="rounded-3xl border border-border/50 dark:border-white/[0.07] shadow-sm bg-gradient-to-br from-teal-500/10 via-card to-emerald-500/10 dark:from-teal-950/30 dark:via-card dark:to-emerald-950/20 overflow-hidden">
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-500/15 flex items-center justify-center shrink-0">
                <PiggyBank className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-foreground truncate">This Month Saved</p>
                  {monthCount > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-foreground/80 tabular-nums shrink-0">
                      {monthCount}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="text-xs text-teal-700 dark:text-teal-300 font-semibold px-2.5 py-1 rounded-full bg-teal-500/12 hover:bg-teal-500/20 transition active:scale-95 inline-flex items-center gap-1 shrink-0"
            >
              <History className="w-3 h-3" /> History
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <p className="text-2xl sm:text-[28px] font-extrabold tracking-tight tabular-nums text-[#065F46] dark:text-[#34D399]">
              {formatAmount(thisMonth)}
            </p>
            {cvOn && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399] tabular-nums">
                {cvRates.length === 1 ? `${cvRates[0]}% p.a.` : 'Current Value'}
              </span>
            )}
          </div>

          {thisMonth > 0 && monthBreakdown.length > 0 && (
            <div className="space-y-2">
              <div className="h-1.5 w-full rounded-full bg-muted/70 overflow-hidden flex gap-0.5">
                {monthBreakdown.map((item, idx) => (
                  <div
                    key={item.type}
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(4, (item.value / thisMonth) * 100)}%`,
                      backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length],
                    }}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {monthBreakdown.map((item, idx) => (
                  <span
                    key={item.type}
                    className="inline-flex items-center gap-1 rounded-full bg-background/70 dark:bg-white/[0.05] border border-border/40 px-2 py-0.5 text-[10px] font-medium text-foreground/85 tabular-nums"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                    />
                    {item.type} · {formatAmount(item.value)}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <Button
              onClick={openAdd}
              className="h-10 rounded-2xl gap-1.5 text-xs font-semibold bg-gradient-to-r from-[#065F46] to-[#10B981] hover:opacity-95 text-white border-0 shadow-sm active:scale-[0.98] transition"
            >
              <Plus className="w-4 h-4" /> Add
            </Button>
            <Button
              onClick={openWithdraw}
              variant="outline"
              className="h-10 rounded-2xl gap-1.5 text-xs font-semibold border-border/60 bg-background/70 hover:bg-muted/60 active:scale-[0.98] transition"
            >
              <Minus className="w-4 h-4" /> Withdraw
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={(v) => { if (!v) resetForm(); else setFormOpen(true); }}>
        <DialogContent className="max-w-sm w-[95vw] rounded-3xl bg-gradient-to-br from-card via-card to-teal-500/5 border-0 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-teal-500 to-emerald-500 bg-clip-text text-transparent">
              {editing ? 'Edit Entry' : mode === 'add' ? 'Add Savings' : 'Withdraw Savings'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Type</label>
              <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
                <SelectTrigger className="h-11 rounded-xl mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {typeOptions.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.type === 'Other' && (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">New Category Name</label>
                <Input
                  value={form.customName}
                  onChange={(e) => setForm((f) => ({ ...f, customName: e.target.value }))}
                  className="h-11 rounded-xl mt-1"
                  placeholder="e.g. Gold, Real Estate"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Name</label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="h-11 rounded-xl mt-1"
                placeholder="e.g. HDFC SIP"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Amount ({currency.symbol})
              </label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.001"
                min="0"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                className="h-11 rounded-xl text-base mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Date</label>
              <DatePickerField
                value={form.date}
                onChange={(v) => setForm((f) => ({ ...f, date: v }))}
                className="h-11 rounded-xl mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Notes</label>
              <Input
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="h-11 rounded-xl mt-1"
                placeholder="Optional"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                onClick={handleSave}
                disabled={upsert.isPending}
                className={`flex-1 h-12 rounded-2xl gap-2 font-semibold text-white border-0 shadow-lg active:scale-95 transition-all ${
                  mode === 'withdraw' ? 'bg-[#065F46] hover:bg-[#065F46]/90' : 'bg-gradient-to-r from-[#065F46] to-[#10B981]'
                }`}
              >
                <Save className="w-5 h-5" /> {editing ? 'Update' : 'Save'}
              </Button>
              <Button variant="outline" onClick={resetForm} className="h-12 rounded-2xl px-4">
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-md w-[95vw] max-h-[85svh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-teal-500 to-emerald-500 bg-clip-text text-transparent">
              Savings History
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {(entries || []).length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No entries yet.</p>
            ) : (
              <div className="rounded-2xl bg-background/60 overflow-hidden divide-y divide-border/50 max-h-[60vh] overflow-y-auto">
                {(entries || []).map((e) => {
                  const amt = Number(e.amount_invested);
                  const isWithdraw = amt < 0;
                  return (
                    <div key={e.id} className="flex items-center gap-2 px-3 py-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isWithdraw ? 'bg-rose-500/15 text-rose-600' : 'bg-emerald-500/15 text-emerald-600'
                        }`}
                      >
                        {isWithdraw ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold tabular-nums ${isWithdraw ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {isWithdraw ? '-' : '+'}
                          {formatAmount(Math.abs(amt))}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {e.type} · {e.name} · {e.month}/{e.year}
                          {e.notes ? ` · ${e.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => openEdit(e)}
                          className="text-muted-foreground hover:text-foreground active:scale-90 transition-all p-1.5 rounded-lg hover:bg-muted/50"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => remove.mutate(e.id)}
                          className="text-muted-foreground hover:text-destructive active:scale-90 transition-all p-1.5 rounded-lg hover:bg-muted/50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
