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

interface Props { month: number; year: number; }

export default function ThisMonthSavedCard({ month, year }: Props) {
  const { user } = useAuth();
  const { formatAmount, currency } = useCurrency();
  const qc = useQueryClient();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Savings | null>(null);
  const [mode, setMode] = useState<'add' | 'withdraw'>('add');
  const [form, setForm] = useState({
    type: 'SIP', customName: '', name: '', amount: '', notes: '',
    date: new Date().toISOString().split('T')[0],
  });

  const { data: entries } = useQuery({
    queryKey: ['savings_non_emergency', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('savings').select('*')
        .neq('type', 'Emergency Fund')
        .order('year', { ascending: false }).order('month', { ascending: false }).order('created_at', { ascending: false });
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
    mutationFn: async (row: { id?: string; type: string; name: string; amount: number; notes: string; date: string }) => {
      const d = new Date(row.date);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      if (row.id) {
        const prev = editing;
        const set = { type: row.type, name: row.name, amount_invested: row.amount, notes: row.notes || null, month: m, year: y };
        const { error } = await supabase.from('savings').update(set).eq('id', row.id);
        if (error) throw error;
        if (prev) recordAction(`Edited savings · ${prev.name}`,
          { kind: 'update', table: 'savings', id: row.id, set, prev },
          { kind: 'update', table: 'savings', id: row.id, set: prev, prev: set });
      } else {
        const { data: ins, error } = await supabase.from('savings').insert({
          user_id: user!.id, type: row.type, name: row.name,
          month: m, year: y, amount_invested: row.amount, current_value: 0,
          notes: row.notes || null, sort_order: 0,
        }).select().single();
        if (error) throw error;
        recordAction(`Added savings · ${row.name}`,
          { kind: 'insert', table: 'savings', row: ins },
          { kind: 'delete', table: 'savings', row: { id: ins.id } });
      }
    },
    onSuccess: () => { invalidate(); toast.success(editing ? 'Updated' : (mode === 'add' ? 'Savings added' : 'Withdrawal recorded')); resetForm(); },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = (entries || []).find(e => e.id === id);
      const { error } = await supabase.from('savings').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted savings · ${prev.name}`,
        { kind: 'delete', table: 'savings', row: prev },
        { kind: 'insert', table: 'savings', row: prev });
    },
    onSuccess: () => { invalidate(); toast.success('Deleted'); },
  });

  const { project, isAnyOn, getCat } = useCurrentValue();
  const { filterVisible } = useInvestmentPrefs();
  const visibleEntries = useMemo(() => filterVisible(entries), [filterVisible, entries]);
  const entryTypes = useMemo(() => [...new Set(visibleEntries.map(e => e.type))], [visibleEntries]);
  const cvOn = isAnyOn(entryTypes);
  const cvRates = useMemo(
    () => [...new Set(entryTypes.filter(t => getCat(t).enabled).map(t => getCat(t).rate))],
    [entryTypes, getCat]);
  const thisMonth = useMemo(() =>
    visibleEntries.filter(e => e.month === month && e.year === year).reduce((s, e) => {
      const amt = Number(e.amount_invested);
      return s + project(amt, e.month, e.year, e.type);
    }, 0),
    [visibleEntries, month, year, project]);
  const typeOptions = useMemo(() => collectSavingsTypes(entries), [entries]);

  const resetForm = () => {
    setForm({ type: 'SIP', customName: '', name: '', amount: '', notes: '', date: new Date().toISOString().split('T')[0] });
    setEditing(null);
    setFormOpen(false);
  };

  const openAdd = () => { setMode('add'); setEditing(null); setForm({ type: 'SIP', customName: '', name: '', amount: '', notes: '', date: new Date().toISOString().split('T')[0] }); setFormOpen(true); };
  const openWithdraw = () => { setMode('withdraw'); setEditing(null); setForm({ type: 'SIP', customName: '', name: 'Withdrawal', amount: '', notes: '', date: new Date().toISOString().split('T')[0] }); setFormOpen(true); };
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
    if (!raw || raw <= 0) { toast.error('Enter a valid amount'); return; }
    if (!form.name.trim()) { toast.error('Enter a name'); return; }
    let type = form.type;
    if (type === 'Other') {
      const custom = form.customName.trim();
      if (!custom) { toast.error('Enter a category name for Other'); return; }
      addCustomSavingsType(custom, user?.id);
      type = custom;
    }
    const signed = mode === 'withdraw' ? -raw : raw;
    upsert.mutate({ id: editing?.id, type, name: form.name.trim(), amount: signed, notes: form.notes, date: form.date });
  };

  return (
    <>
      <Card className="border-0 shadow-md bg-gradient-to-br from-teal-500/15 via-card to-emerald-500/15 dark:from-teal-900/25 dark:to-emerald-900/25 rounded-3xl overflow-hidden">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-teal-500/20 flex items-center justify-center">
                <PiggyBank className="w-5 h-5 text-teal-500" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground">This Month Saved</p>
                <p className="text-[11px] text-muted-foreground">Investments &amp; savings</p>
              </div>
            </div>
            <button
              onClick={() => setHistoryOpen(true)}
              className="text-xs text-teal-600 dark:text-teal-400 font-medium px-2.5 py-1 rounded-full bg-teal-500/10 hover:bg-teal-500/20 transition-all active:scale-95 inline-flex items-center gap-1"
            >
              <History className="w-3 h-3" /> History
            </button>
          </div>

          <div className="text-center py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Saved This Month</p>
            <p className={`text-3xl font-extrabold bg-gradient-to-r from-teal-500 to-emerald-500 bg-clip-text text-transparent mt-1`}>{formatAmount(thisMonth)}</p>
            {cvOn && <p className="text-[11px] text-[#10B981] dark:text-[#34D399] mt-1 font-medium">{cvRates.length === 1 ? `Current value at ${cvRates[0]}% p.a.` : 'Showing current value with returns'}</p>}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button onClick={openAdd} className="h-12 rounded-2xl gap-2 font-semibold bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white border-0 shadow-lg active:scale-95 transition-all">
              <Plus className="w-5 h-5" /> Add
            </Button>
            <Button onClick={openWithdraw} variant="outline" className="h-12 rounded-2xl gap-2 font-semibold border-2 border-teal-500/30 hover:bg-teal-500/10 active:scale-95 transition-all">
              <Minus className="w-5 h-5" /> Withdraw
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
              <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger className="h-11 rounded-xl mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>{typeOptions.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {form.type === 'Other' && (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">New Category Name</label>
                <Input value={form.customName} onChange={e => setForm(f => ({ ...f, customName: e.target.value }))} className="h-11 rounded-xl mt-1" placeholder="e.g. Gold, Real Estate — becomes its own category" />
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Name</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="h-11 rounded-xl mt-1" placeholder="e.g. HDFC SIP" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Amount ({currency.symbol})</label>
              <Input type="number" inputMode="decimal" step="0.001" min="0" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-11 rounded-xl text-base mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Date</label>
              <DatePickerField value={form.date} onChange={(v) => setForm(f => ({ ...f, date: v }))} className="h-11 rounded-xl mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Notes</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-11 rounded-xl mt-1" placeholder="Optional" />
            </div>
            <div className="flex gap-2 pt-1">
              <Button onClick={handleSave} disabled={upsert.isPending} className={`flex-1 h-12 rounded-2xl gap-2 font-semibold text-white border-0 shadow-lg active:scale-95 transition-all ${mode === 'withdraw' ? 'bg-[#065F46] hover:bg-[#065F46]/90' : 'bg-gradient-to-r from-[#065F46] to-[#10B981]'}`}>
                <Save className="w-5 h-5" /> {editing ? 'Update' : 'Save'}
              </Button>
              <Button variant="outline" onClick={resetForm} className="h-12 rounded-2xl px-4"><X className="w-5 h-5" /></Button>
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
                {(entries || []).map(e => {
                  const amt = Number(e.amount_invested);
                  const isWithdraw = amt < 0;
                  return (
                    <div key={e.id} className="flex items-center gap-2 px-3 py-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isWithdraw ? 'bg-rose-500/15 text-rose-600' : 'bg-emerald-500/15 text-emerald-600'}`}>
                        {isWithdraw ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold ${isWithdraw ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {isWithdraw ? '-' : '+'}{formatAmount(Math.abs(amt))}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {e.type} · {e.name} · {e.month}/{e.year}{e.notes ? ` · ${e.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button onClick={() => openEdit(e)} className="text-muted-foreground hover:text-foreground active:scale-90 transition-all p-1.5 rounded-lg hover:bg-muted/50"><Pencil className="w-4 h-4" /></button>
                        <button onClick={() => remove.mutate(e.id)} className="text-muted-foreground hover:text-destructive active:scale-90 transition-all p-1.5 rounded-lg hover:bg-muted/50"><Trash2 className="w-4 h-4" /></button>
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
