import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useSalaryBudget, useIncoming, useOutgoing } from '@/hooks/useBudgetData';
import { useMonthYear } from '@/contexts/MonthYearContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Trash2, Check, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { recordAction, type Op } from '@/lib/actionHistory';

type Row = {
  id: string; category_name: string; amount: number; date: string; notes: string | null;
  payment_method: string | null; raw_share_text: string | null;
};

const METHODS = ['Cash', 'Card', 'UPI', 'Bank Transfer'];

export default function UnsettledInbox() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { formatAmount } = useCurrency();
  const { month, year } = useMonthYear();
  const { data: budget } = useSalaryBudget(month, year);
  const { data: incoming } = useIncoming(month, year);
  const { data: outgoing } = useOutgoing(month, year);

  const q = useQuery({
    queryKey: ['unsettled_tx', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transactions').select('*').eq('is_unsettled', true).order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as Row[];
    },
    enabled: !!user,
  });

  const [open, setOpen] = useState<Row | null>(null);
  const [form, setForm] = useState({ category_name: '', amount: '', payment_method: 'none', deduct_from_id: 'none' });

  const openRow = (r: Row) => {
    setOpen(r);
    setForm({
      category_name: r.category_name || '',
      amount: String(r.amount || ''),
      payment_method: r.payment_method || 'none',
      deduct_from_id: 'none',
    });
  };

  const settle = useMutation({
    mutationFn: async () => {
      if (!open) return;
      const amount = Number(form.amount);
      if (!form.category_name || !amount) throw new Error('Category & amount required');
      const deductId = form.deduct_from_id === 'none' ? null : form.deduct_from_id;
      const deductName = deductId ? (incoming || []).find(i => i.id === deductId)?.source ?? null : null;
      const patch = {
        category_name: form.category_name,
        amount,
        payment_method: form.payment_method === 'none' ? null : form.payment_method,
        deduct_from_id: deductId,
        deduct_from_name: deductName,
        is_unsettled: false,
      };
      const { error } = await supabase.from('transactions').update(patch).eq('id', open.id);
      if (error) throw error;
      const forwardOps: Op[] = [{ kind: 'update', table: 'transactions', id: open.id, set: patch, prev: open }];
      const inverseOps: Op[] = [{ kind: 'update', table: 'transactions', id: open.id, set: open, prev: patch }];
      // apply deduction to incoming row
      if (deductId) {
        const { data: row } = await supabase.from('incoming').select('amount').eq('id', deductId).maybeSingle();
        if (row) {
          await supabase.from('incoming').update({ amount: Number(row.amount) - amount }).eq('id', deductId);
          forwardOps.push({ kind: 'adjust', table: 'incoming', id: deductId, delta: -amount });
          inverseOps.unshift({ kind: 'adjust', table: 'incoming', id: deductId, delta: amount });
        }
      }
      recordAction(`Settled inbox transaction · ${form.category_name}`, forwardOps, inverseOps);
    },
    onSuccess: () => {
      toast.success('Moved to your budget');
      qc.invalidateQueries({ queryKey: ['unsettled_tx'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['incoming'] });
      setOpen(null);
    },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const prev = (q.data || []).find(r => r.id === id);
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(
        `Deleted inbox transaction · ${prev.category_name}`,
        { kind: 'delete', table: 'transactions', row: prev },
        { kind: 'insert', table: 'transactions', row: prev },
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['unsettled_tx'] }),
  });

  const rows = q.data || [];
  const totalRaw = useMemo(() => rows.reduce((s, r) => s + Number(r.amount || 0), 0), [rows]);

  return (
    <DetailPageShell title="Unsettled Inbox" closeTo="/transactions">
      <Card className="border-0 shadow-lg rounded-3xl bg-gradient-to-br from-amber-500/15 via-orange-500/15 to-rose-500/15">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow"><Inbox className="w-5 h-5" /></div>
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Awaiting sorting</p>
            <p className="text-lg font-extrabold">{rows.length} · {formatAmount(totalRaw)}</p>
            <p className="text-[10px] text-muted-foreground">Excluded from dashboard until you assign a category.</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-0 shadow-sm rounded-3xl">
        <CardContent className="p-3 space-y-2">
          {rows.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-6">Nothing here yet. Share a transaction from another app to send it here.</p>
          )}
          {rows.map(r => (
            <div key={r.id} className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-muted/40">
              <button onClick={() => openRow(r)} className="flex-1 min-w-0 text-left">
                <p className="text-sm font-semibold truncate">{r.category_name || 'Uncategorized'}</p>
                <p className="text-[10px] text-muted-foreground truncate">{r.notes || r.raw_share_text || '—'}</p>
              </button>
              <p className="text-sm font-bold">{formatAmount(Number(r.amount))}</p>
              <button onClick={() => del.mutate(r.id)} className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader><DialogTitle>Sort into budget</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {open?.raw_share_text && (
              <p className="text-[11px] text-muted-foreground bg-muted/40 rounded-xl p-2 line-clamp-3">{open.raw_share_text}</p>
            )}
            <div>
              <label className="text-xs">Category</label>
              <Select value={form.category_name} onValueChange={v => setForm(f => ({ ...f, category_name: v }))}>
                <SelectTrigger className="h-10 rounded-xl mt-1"><SelectValue placeholder="Pick" /></SelectTrigger>
                <SelectContent>
                  {(budget || []).map(c => <SelectItem key={c.id} value={c.source}>{c.source}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input value={form.category_name} onChange={e => setForm(f => ({ ...f, category_name: e.target.value }))} placeholder="or type a name" className="h-10 rounded-xl mt-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs">Amount</label>
                <Input type="number" step="0.001" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-10 rounded-xl mt-1" />
              </div>
              <div>
                <label className="text-xs">Method</label>
                <Select value={form.payment_method} onValueChange={v => setForm(f => ({ ...f, payment_method: v }))}>
                  <SelectTrigger className="h-10 rounded-xl mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {METHODS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs">Deduct from</label>
              <Select value={form.deduct_from_id} onValueChange={v => setForm(f => ({ ...f, deduct_from_id: v }))}>
                <SelectTrigger className="h-10 rounded-xl mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {(incoming || []).map(i => <SelectItem key={i.id} value={i.id}>{i.source}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => settle.mutate()} disabled={settle.isPending} className="w-full h-11 rounded-2xl gap-1.5 bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
              <Check className="w-4 h-4" /> Settle to budget
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DetailPageShell>
  );
}
