import { useState, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Shield, Plus, Minus, Pencil, Trash2, Save, X, EyeOff } from 'lucide-react';
import DatePickerField from '@/components/DatePickerField';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Savings } from '@/hooks/useSavings';
import { recordAction } from '@/lib/actionHistory';
import { toast } from 'sonner';

interface Props {
  month: number;
  year: number;
}

export default function EmergencyFundCard({ month, year }: Props) {
  const { user } = useAuth();
  const { formatAmount, currency } = useCurrency();
  const { isOn, project } = useCurrentValue();
  const { isHidden } = useInvestmentPrefs();
  const cvEnabled = isOn('Emergency Fund');
  const qc = useQueryClient();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Savings | null>(null);
  const [mode, setMode] = useState<'add' | 'withdraw'>('add');
  const [form, setForm] = useState({
    amount: '',
    notes: '',
    date: new Date().toISOString().split('T')[0],
  });

  const { data: entries } = useQuery({
    queryKey: ['emergency_fund', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('savings')
        .select('*')
        .eq('type', 'Emergency Fund')
        .order('year', { ascending: false })
        .order('month', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Savings[];
    },
    enabled: !!user,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['emergency_fund'] });
    qc.invalidateQueries({ queryKey: ['savings'] });
    qc.invalidateQueries({ queryKey: ['savings_all'] });
  };

  const upsert = useMutation({
    mutationFn: async (row: { id?: string; amount: number; notes: string; date: string }) => {
      const d = new Date(row.date);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      if (row.id) {
        const prev = editing;
        const set = { amount_invested: row.amount, notes: row.notes || null, month: m, year: y };
        const { error } = await supabase.from('savings').update(set).eq('id', row.id);
        if (error) throw error;
        if (prev) {
          recordAction(
            'Edited Emergency Fund',
            { kind: 'update', table: 'savings', id: row.id, set, prev },
            { kind: 'update', table: 'savings', id: row.id, set: prev, prev: set },
          );
        }
      } else {
        const { data: ins, error } = await supabase
          .from('savings')
          .insert({
            user_id: user!.id,
            type: 'Emergency Fund',
            name: 'Emergency Fund',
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
          row.amount < 0 ? 'Withdrew from Emergency Fund' : 'Added to Emergency Fund',
          { kind: 'insert', table: 'savings', row: ins },
          { kind: 'delete', table: 'savings', row: { id: ins.id } },
        );
      }
    },
    onSuccess: () => {
      invalidate();
      toast.success(editing ? 'Updated' : mode === 'add' ? 'Added to emergency fund' : 'Withdrawal recorded');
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
          'Deleted Emergency Fund entry',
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

  const efHidden = isHidden('Emergency Fund');
  const total = useMemo(
    () =>
      efHidden
        ? 0
        : (entries || []).reduce((s, e) => {
            const amt = Number(e.amount_invested);
            return s + project(amt, e.month, e.year, 'Emergency Fund');
          }, 0),
    [entries, project, efHidden],
  );
  const thisMonth = useMemo(
    () =>
      efHidden
        ? 0
        : (entries || [])
            .filter((e) => e.month === month && e.year === year)
            .reduce((s, e) => s + Number(e.amount_invested), 0),
    [entries, month, year, efHidden],
  );

  const resetForm = () => {
    setForm({ amount: '', notes: '', date: new Date().toISOString().split('T')[0] });
    setEditing(null);
    setFormOpen(false);
  };

  const openAdd = () => {
    setMode('add');
    setEditing(null);
    setForm({ amount: '', notes: '', date: new Date().toISOString().split('T')[0] });
    setFormOpen(true);
  };

  const openWithdraw = () => {
    setMode('withdraw');
    setEditing(null);
    setForm({ amount: '', notes: '', date: new Date().toISOString().split('T')[0] });
    setFormOpen(true);
  };

  const openEdit = (e: Savings) => {
    setEditing(e);
    const amt = Number(e.amount_invested);
    setMode(amt < 0 ? 'withdraw' : 'add');
    setForm({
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
    const signed = mode === 'withdraw' ? -raw : raw;
    upsert.mutate({ id: editing?.id, amount: signed, notes: form.notes, date: form.date });
  };

  return (
    <>
      <Card
        onClick={() => setHistoryOpen(true)}
        className={`cursor-pointer rounded-3xl border border-orange-500/20 shadow-sm hover:shadow-md active:scale-[0.99] transition bg-gradient-to-br from-orange-500/12 via-card to-amber-500/14 dark:from-orange-950/35 dark:via-card dark:to-amber-950/25 overflow-hidden ${
          efHidden ? 'opacity-70' : ''
        }`}
      >
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-orange-500/15 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-orange-600 dark:text-amber-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground truncate">Emergency Fund</p>
                {cvEnabled && !efHidden && (
                  <p className="text-[10px] font-medium text-muted-foreground">Current Value</p>
                )}
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums bg-gradient-to-r from-amber-600 to-orange-500 dark:from-amber-300 dark:to-orange-400 bg-clip-text text-transparent">
                {formatAmount(total)}
              </p>
              {efHidden ? (
                <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                  <EyeOff className="w-2.5 h-2.5" /> Hidden
                </span>
              ) : (
                <span
                  className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                    thisMonth > 0
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : thisMonth < 0
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {thisMonth >= 0 ? '+' : ''}
                  {formatAmount(thisMonth)}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <Button
              onClick={(e) => {
                e.stopPropagation();
                openAdd();
              }}
              className="h-10 rounded-2xl gap-1.5 text-xs font-semibold bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500 hover:opacity-95 text-white border-0 shadow-sm active:scale-[0.98] transition"
            >
              <Plus className="w-4 h-4" /> Add
            </Button>
            <Button
              onClick={(e) => {
                e.stopPropagation();
                openWithdraw();
              }}
              variant="outline"
              className="h-10 rounded-2xl gap-1.5 text-xs font-semibold border-border/60 bg-background/70 hover:bg-muted/60 active:scale-[0.98] transition"
            >
              <Minus className="w-4 h-4" /> Withdraw
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit / Withdraw form */}
      <Dialog open={formOpen} onOpenChange={(v) => { if (!v) resetForm(); else setFormOpen(true); }}>
        <DialogContent className="max-w-sm w-[95vw] rounded-3xl bg-gradient-to-br from-card via-card to-amber-500/10 border-0 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-amber-600 to-orange-500 bg-clip-text text-transparent">
              {editing ? 'Edit Entry' : mode === 'add' ? 'Add to Emergency Fund' : 'Withdraw from Emergency Fund'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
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
                autoFocus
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
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Notes (optional)</label>
              <Input
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="h-11 rounded-xl mt-1"
                placeholder="e.g. Bonus contribution"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                onClick={handleSave}
                disabled={upsert.isPending}
                className={`flex-1 h-12 rounded-2xl gap-2 font-semibold text-white border-0 shadow-lg active:scale-95 transition-all ${
                  mode === 'withdraw' ? 'bg-amber-700 hover:bg-amber-700/90' : 'bg-gradient-to-r from-orange-600 to-amber-500'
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

      {/* History dialog */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-md w-[95vw] max-h-[85svh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-amber-600 to-orange-500 bg-clip-text text-transparent">
              Emergency Fund History
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <div className="text-center py-3 rounded-2xl bg-amber-500/10">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Total Balance</p>
              <p className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{formatAmount(total)}</p>
            </div>
            {(entries || []).length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No entries yet.</p>
            ) : (
              <div className="rounded-2xl bg-background/60 overflow-hidden divide-y divide-border/50 max-h-80 overflow-y-auto">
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
                          {e.month}/{e.year}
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
