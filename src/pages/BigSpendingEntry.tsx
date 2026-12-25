import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DatePickerField from '@/components/DatePickerField';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { recordAction } from '@/lib/actionHistory';

const DEFAULT_CATS = ['Lifestyle','Business','Medical','Travel','Electronics','Home & Furniture','Vehicle','Education','Gifts','Events','Other'];

export default function BigSpendingEntry() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const nav = useNavigate();
  const { user } = useAuth();
  const { currency } = useCurrency();
  const qc = useQueryClient();
  const back = '/big-spendings';
  const [confirmDelete, setConfirmDelete] = useState(false);

  const entryQ = useQuery({
    queryKey: ['big_spending_one', id],
    queryFn: async () => {
      if (isNew) return null;
      const { data, error } = await supabase.from('big_spendings').select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!id && !isNew,
  });

  const catsQ = useQuery({
    queryKey: ['big_spending_categories', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('big_spending_categories').select('name').order('name');
      if (error) throw error;
      return (data || []).map(r => r.name as string);
    },
    enabled: !!user,
  });
  const allCats = Array.from(new Set([...(catsQ.data || []), ...DEFAULT_CATS]));

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ category: 'Lifestyle', amount: '', date: today, notes: '' });

  useEffect(() => {
    if (!isNew && entryQ.data) {
      const e: any = entryQ.data;
      setForm({ category: e.category, amount: String(e.amount), date: e.date, notes: e.notes || '' });
    }
  }, [entryQ.data, isNew]);

  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(form.amount);
      if (!form.category.trim() || !amount) throw new Error('Category and amount required');
      const payload = { category: form.category.trim(), amount, date: form.date, notes: form.notes || null };
      if (isNew) {
        const { data: ins, error } = await supabase.from('big_spendings').insert({ ...payload, user_id: user!.id }).select().single();
        if (error) throw error;
        recordAction(
          `Added big spending · ${payload.category}`,
          { kind: 'insert', table: 'big_spendings', row: ins },
          { kind: 'delete', table: 'big_spendings', row: { id: ins.id } },
        );
      } else {
        const prev = entryQ.data;
        const { error } = await supabase.from('big_spendings').update(payload).eq('id', id!);
        if (error) throw error;
        if (prev) recordAction(
          `Edited big spending · ${payload.category}`,
          { kind: 'update', table: 'big_spendings', id: id!, set: payload, prev },
          { kind: 'update', table: 'big_spendings', id: id!, set: prev, prev: payload },
        );
      }
    },
    onSuccess: () => { toast.success(isNew ? 'Added' : 'Updated'); qc.invalidateQueries({ queryKey: ['big_spendings'] }); nav(back); },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const del = useMutation({
    mutationFn: async () => {
      const prev = entryQ.data;
      const { error } = await supabase.from('big_spendings').delete().eq('id', id!);
      if (error) throw error;
      if (prev) recordAction(
        `Deleted big spending · ${(prev as any).category}`,
        { kind: 'delete', table: 'big_spendings', row: prev },
        { kind: 'insert', table: 'big_spendings', row: prev },
      );
    },
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['big_spendings'] }); nav(back); },
  });

  return (
    <DetailPageShell title={isNew ? 'New Big Spending' : 'Big Spending'} closeTo={back}>
      <Card className="border-0 shadow-md rounded-3xl">
        <CardContent className="p-4 space-y-3">
          <div>
            <Label className="text-xs">Category</Label>
            <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
              <SelectTrigger className="h-11 rounded-xl mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>{allCats.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
            <Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="or type" className="h-10 rounded-xl mt-2" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Amount ({currency.symbol})</Label>
              <Input type="number" step="0.001" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-11 rounded-xl mt-1" />
            </div>
            <div>
              <Label className="text-xs">Date</Label>
              <DatePickerField value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} className="h-11 text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs">Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={3} className="rounded-xl mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button onClick={() => save.mutate()} disabled={save.isPending} className="h-11 rounded-2xl gap-1.5 bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
              <Save className="w-4 h-4" /> Save
            </Button>
            {!isNew && (
              <Button variant="outline" onClick={() => setConfirmDelete(true)} className="h-11 rounded-2xl gap-1.5 text-muted-foreground border-border/60">
                <Trash2 className="w-4 h-4" /> Delete
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this entry?"
        description="This removes the big-spending entry from your log (you can still undo it from Undo History)."
        confirmLabel="Delete"
        onConfirm={() => {
          setConfirmDelete(false);
          del.mutate();
        }}
      />
    </DetailPageShell>
  );
}
