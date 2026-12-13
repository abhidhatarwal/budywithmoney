import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Plus, Trash2, Pencil, Save, X, CheckCircle2, Circle } from 'lucide-react';
import { useCurrency } from '@/contexts/CurrencyContext';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customLedgerId: string;
  ledgerName: string;
  side: 'in' | 'out';
  windowStart?: Date;
  windowEnd?: Date;
  monthLabel?: string;
}

const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function CustomLedgerDialog({ open, onOpenChange, customLedgerId, ledgerName, side, windowStart, windowEnd, monthLabel }: Props) {
  const { user } = useAuth();
  const { formatAmount, currency } = useCurrency();
  const qc = useQueryClient();

  const startStr = windowStart ? fmt(windowStart) : undefined;
  const endStr = windowEnd ? fmt(windowEnd) : undefined;

  const entries = useQuery({
    queryKey: ['custom_ledger_entries', user?.id, customLedgerId, startStr ?? 'all', endStr ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('ledger_entries' as any).select('*').eq('custom_ledger_id', customLedgerId);
      if (startStr) q = q.gte('date', startStr);
      if (endStr) q = q.lt('date', endStr);
      const { data, error } = await q.order('date', { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user && open,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['custom_ledger_entries'] });

  const add = useMutation({
    mutationFn: async (row: any) => {
      const { error } = await supabase.from('ledger_entries' as any).insert({
        user_id: user!.id,
        ledger_type: side === 'in' ? 'lended' : 'borrowed',
        custom_ledger_id: customLedgerId,
        person_name: row.person_name,
        amount: row.amount, date: row.date, notes: row.notes ?? null,
      } as any);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: async ({ id, ...rest }: any) => {
      const { error } = await supabase.from('ledger_entries' as any).update(rest).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ledger_entries' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const defaultDate = (() => {
    if (!windowStart || !windowEnd) return new Date().toISOString().split('T')[0];
    const today = new Date();
    if (today >= windowStart && today < windowEnd) return today.toISOString().split('T')[0];
    return windowStart.toISOString().split('T')[0];
  })();

  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ person_name: '', amount: '', date: defaultDate, notes: '' });
  useEffect(() => { if (!open) { setAdding(false); setEditingId(null); setForm({ person_name: '', amount: '', date: defaultDate, notes: '' }); } }, [open]);

  const reset = () => { setEditingId(null); setAdding(false); setForm({ person_name: '', amount: '', date: defaultDate, notes: '' }); };
  const handleSave = () => {
    const payload = { person_name: form.person_name.trim(), amount: Number(form.amount), date: form.date, notes: form.notes || null };
    if (!payload.person_name || !payload.amount) return;
    if (editingId) update.mutate({ id: editingId, ...payload });
    else add.mutate(payload);
    reset();
  };
  const startEdit = (e: any) => {
    setEditingId(e.id); setAdding(true);
    setForm({ person_name: e.person_name, amount: String(e.amount), date: e.date, notes: e.notes || '' });
  };

  const isIn = side === 'in';
  const grad = isIn ? 'from-emerald-500 to-teal-400' : 'from-rose-500 to-orange-400';
  const bg = isIn ? 'from-emerald-500/10 via-card to-teal-500/10' : 'from-rose-500/10 via-card to-orange-500/10';
  const total = (entries.data || []).reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className={`max-w-md max-h-[88svh] overflow-y-auto rounded-3xl border-0 shadow-2xl backdrop-blur-2xl bg-gradient-to-br ${bg} animate-scale-in`}>
        <DialogHeader>
          <DialogTitle className={`text-xl font-bold bg-gradient-to-r ${grad} bg-clip-text text-transparent`}>{ledgerName}</DialogTitle>
          {monthLabel && <p className="text-[11px] text-muted-foreground">Showing entries for {monthLabel} only.</p>}
        </DialogHeader>

        <div className="space-y-3">
          {!adding && (
            <Button onClick={() => setAdding(true)} className="w-full rounded-xl gap-2 active:scale-95">
              <Plus className="w-4 h-4" /> Add Entry
            </Button>
          )}
          {adding && (
            <div className="rounded-2xl bg-background/70 backdrop-blur-md p-3 space-y-2 animate-fade-in">
              <Input placeholder="Source / Person name" value={form.person_name} onChange={e => setForm(f => ({ ...f, person_name: e.target.value }))} className="h-9 rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" step="0.001" placeholder={`Amount (${currency.symbol})`} value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-9 rounded-lg" />
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="h-9 rounded-lg" />
              </div>
              <Input placeholder="Notes (optional)" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-9 rounded-lg" />
              <div className="flex gap-2">
                <Button onClick={handleSave} className="flex-1 rounded-lg gap-2"><Save className="w-4 h-4" /> {editingId ? 'Update' : 'Save'}</Button>
                <Button variant="outline" onClick={reset} className="rounded-lg"><X className="w-4 h-4" /></Button>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-background/60 overflow-hidden">
            {(entries.data || []).length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">No entries yet.</p>
            )}
            <div className="divide-y divide-border/50 max-h-80 overflow-y-auto">
              {(entries.data || []).map(e => (
                <div key={e.id} className={`grid grid-cols-12 gap-2 px-3 py-2 items-center text-xs ${e.is_settled ? 'opacity-50 line-through' : ''}`}>
                  <div className="col-span-4 truncate">
                    <p className="font-medium text-foreground truncate">{e.person_name}</p>
                    {e.notes && <p className="text-[10px] text-muted-foreground truncate">{e.notes}</p>}
                  </div>
                  <div className={`col-span-3 text-right font-semibold ${isIn ? 'text-emerald-600' : 'text-rose-600'}`}>{formatAmount(Number(e.amount))}</div>
                  <div className="col-span-3 text-muted-foreground">{e.date}</div>
                  <div className="col-span-2 flex justify-end gap-1">
                    <button onClick={() => update.mutate({ id: e.id, is_settled: !e.is_settled })} className="text-muted-foreground hover:text-emerald-600 active:scale-90" title={e.is_settled ? 'Unsettle' : 'Mark settled'}>
                      {e.is_settled ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                    </button>
                    <button onClick={() => startEdit(e)} className="text-muted-foreground hover:text-foreground active:scale-90"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => remove.mutate(e.id)} className="text-muted-foreground hover:text-destructive active:scale-90"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-background/40 text-sm font-bold border-t border-border/60">
              <div className="col-span-7">Total</div>
              <div className={`col-span-5 text-right ${isIn ? 'text-emerald-600' : 'text-rose-600'}`}>{formatAmount(total)}</div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
