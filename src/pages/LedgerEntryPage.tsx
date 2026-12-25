import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { isEmiLedger } from '@/hooks/useCustomLedgers';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import DatePickerField from '@/components/DatePickerField';
import { Save, Trash2, CheckCircle2, Circle, Plus, Minus } from 'lucide-react';
import { toast } from 'sonner';
import AmountDialog from '@/components/AmountDialog';
import ConfirmDialog from '@/components/ConfirmDialog';
import { recordAction } from '@/lib/actionHistory';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

type Side = 'in' | 'out';

export default function LedgerEntryPage({ side }: { side: Side }) {
  const { lid, eid } = useParams<{ lid: string; eid: string }>();
  const nav = useNavigate();
  const { user } = useAuth();
  const { currency } = useCurrency();
  const qc = useQueryClient();
  const isNew = eid === 'new';
  const back = `/${side === 'in' ? 'incoming' : 'outgoing'}/ledger/${lid}`;

  const ledgerQ = useQuery({
    queryKey: ['custom_ledger_one', lid],
    queryFn: async () => {
      const { data, error } = await supabase.from('custom_ledgers' as any).select('*').eq('id', lid!).maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!lid,
  });
  const ledgerName = ledgerQ.data?.name || 'Ledger';
  const recurring = isEmiLedger(ledgerName);

  const entryQ = useQuery({
    queryKey: ['ledger_entry_one', eid],
    queryFn: async () => {
      if (isNew) return null;
      const { data, error } = await supabase.from('ledger_entries' as any).select('*').eq('id', eid!).maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!eid && !isNew,
  });

  const today = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({
    person_name: '',
    amount: '',
    date: today,
    notes: '',
    is_settled: false,
    emi_months: '',
    emi_end_month: '' as string | number,
    emi_end_year: '' as string | number,
  });

  useEffect(() => {
    if (!isNew && entryQ.data) {
      setForm({
        person_name: entryQ.data.person_name || '',
        amount: String(entryQ.data.amount || ''),
        date: entryQ.data.date || today,
        notes: entryQ.data.notes || '',
        is_settled: !!entryQ.data.is_settled,
        emi_months: entryQ.data.emi_months ? String(entryQ.data.emi_months) : '',
        emi_end_month: entryQ.data.emi_end_month || '',
        emi_end_year: entryQ.data.emi_end_year || '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryQ.data, isNew]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['custom_ledger_entries'] });
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals_dash'] });
    qc.invalidateQueries({ queryKey: ['emi_total'] });
    qc.invalidateQueries({ queryKey: ['ledger_entry_one'] });
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload: any = {
        person_name: form.person_name.trim(),
        amount: Number(form.amount),
        date: form.date,
        notes: form.notes || null,
        is_settled: form.is_settled,
      };
      if (recurring) {
        payload.emi_months = form.emi_months ? Number(form.emi_months) : null;
        payload.emi_end_month = form.emi_end_month ? Number(form.emi_end_month) : null;
        payload.emi_end_year = form.emi_end_year ? Number(form.emi_end_year) : null;
      }
      if (isNew) {
        const { data: ins, error } = await supabase.from('ledger_entries' as any).insert({
          ...payload,
          user_id: user!.id,
          ledger_type: side === 'in' ? 'lended' : 'borrowed',
          custom_ledger_id: lid,
        }).select().single();
        if (error) throw error;
        recordAction(
          `Added ledger entry · ${payload.person_name}`,
          { kind: 'insert', table: 'ledger_entries', row: ins },
          { kind: 'delete', table: 'ledger_entries', row: { id: (ins as any).id } },
        );
      } else {
        const prev = entryQ.data;
        const { error } = await supabase.from('ledger_entries' as any).update(payload).eq('id', eid!);
        if (error) throw error;
        if (prev) recordAction(
          `Edited ledger entry · ${payload.person_name}`,
          { kind: 'update', table: 'ledger_entries', id: eid!, set: payload, prev },
          { kind: 'update', table: 'ledger_entries', id: eid!, set: prev, prev: payload },
        );
      }
    },
    onSuccess: () => { invalidate(); toast.success(isNew ? 'Entry added' : 'Updated'); nav(back); },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const prev = entryQ.data;
      const { error } = await supabase.from('ledger_entries' as any).delete().eq('id', eid!);
      if (error) throw error;
      if (prev) recordAction(
        `Deleted ledger entry · ${prev.person_name}`,
        { kind: 'delete', table: 'ledger_entries', row: prev },
        { kind: 'insert', table: 'ledger_entries', row: prev },
      );
    },
    onSuccess: () => { invalidate(); toast.success('Deleted'); nav(back); },
  });

  // Auto-compute end month/year from months OR vice-versa
  useEffect(() => {
    if (!recurring) return;
    if (form.emi_months && form.date && (!form.emi_end_month || !form.emi_end_year)) {
      const d = new Date(form.date);
      d.setMonth(d.getMonth() + Number(form.emi_months) - 1);
      setForm(f => ({ ...f, emi_end_month: d.getMonth() + 1, emi_end_year: d.getFullYear() }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.emi_months]);

  const grad = side === 'in' ? 'from-[#065F46] to-[#10B981]' : 'from-[#065F46] to-[#34D399]';
  const accent = 'text-[#065F46] dark:text-[#34D399]';

  const [amtDialog, setAmtDialog] = useState<null | 'add' | 'withdraw'>(null);
  const historyQ = useQuery({
    queryKey: ['ledger_adjustments', eid],
    queryFn: async () => {
      if (isNew) return [];
      const { data, error } = await supabase
        .from('ledger_adjustments' as any)
        .select('*')
        .eq('ledger_entry_id', eid!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !isNew && !!eid,
  });
  const applyAdjust = async (n: number) => {
    const isAdd = amtDialog === 'add';
    const delta = isAdd ? +1 : -1;
    const current = Number(form.amount) || 0;
    const next = Math.max(0, current + delta * n);
    const nextStr = String(Number(next.toFixed(3)));
    setForm(f => ({ ...f, amount: nextStr }));
    if (!isNew && eid) {
      // Persist amount + log history immediately
      const { error: upErr } = await supabase.from('ledger_entries' as any).update({ amount: Number(nextStr) }).eq('id', eid);
      if (upErr) { toast.error(upErr.message); return; }
      const { data: adjIns, error: hErr } = await supabase.from('ledger_adjustments' as any).insert({
        user_id: user!.id,
        ledger_entry_id: eid,
        kind: isAdd ? 'add' : 'withdraw',
        amount: n,
      }).select().single();
      if (hErr) { toast.error(hErr.message); return; }
      const entryDelta = Number((Number(nextStr) - current).toFixed(3));
      recordAction(
        `${isAdd ? 'Added to' : 'Withdrew from'} ledger entry · ${form.person_name || ledgerName}`,
        [
          { kind: 'adjust', table: 'ledger_entries', id: eid, delta: entryDelta },
          { kind: 'insert', table: 'ledger_adjustments', row: adjIns },
        ],
        [
          { kind: 'delete', table: 'ledger_adjustments', row: { id: (adjIns as any).id } },
          { kind: 'adjust', table: 'ledger_entries', id: eid, delta: -entryDelta },
        ],
      );
      qc.invalidateQueries({ queryKey: ['ledger_adjustments', eid] });
      invalidate();
    }
    toast.success(`${isAdd ? 'Added' : 'Withdrew'} ${n}`);
  };

  return (
    <DetailPageShell title={isNew ? `New ${recurring ? 'EMI' : 'Entry'}` : (recurring ? 'EMI Entry' : 'Entry')} closeTo={back}>
      <Card className="border-0 shadow-md rounded-3xl">
        <CardContent className="p-4 space-y-3">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-wide bg-gradient-to-r ${grad} bg-clip-text text-transparent`}>{ledgerName}</p>
          </div>

          {!isNew && (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" onClick={() => setAmtDialog('add')} className="h-14 rounded-2xl gap-2 bg-gradient-to-br from-[#065F46] to-[#10B981] hover:opacity-95 text-white shadow-md active:scale-95">
                <Plus className="w-5 h-5" /> Add Amount
              </Button>
              <Button type="button" onClick={() => setAmtDialog('withdraw')} className="h-14 rounded-2xl gap-2 bg-[#065F46] hover:bg-[#065F46]/90 text-white shadow-md active:scale-95">
                <Minus className="w-5 h-5" /> Withdraw
              </Button>
            </div>
          )}

          <Field label={recurring ? 'EMI name (e.g. ICICI Card EMI)' : 'Source / Person name'}>
            <Input value={form.person_name} onChange={e => setForm(f => ({ ...f, person_name: e.target.value }))} className="h-11 rounded-xl" />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label={`Amount (${currency.symbol})`}>
              <Input type="number" inputMode="decimal" step="0.001" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-11 rounded-xl" />
            </Field>
            <Field label={recurring ? 'Start date' : 'Date'}>
              <DatePickerField value={form.date} onChange={(v) => setForm(f => ({ ...f, date: v }))} className="h-11 text-sm" />
            </Field>
          </div>


          {recurring && (
            <div className="rounded-2xl bg-[#10B981]/5 border border-[#10B981]/25 p-3 space-y-3">
              <p className="text-xs font-semibold text-[#065F46] dark:text-[#34D399]">EMI Duration</p>
              <Field label="Total months">
                <Input type="number" inputMode="numeric" min="1" max="240" value={form.emi_months} onChange={e => setForm(f => ({ ...f, emi_months: e.target.value }))} className="h-11 rounded-xl" placeholder="e.g. 12" />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="End month">
                  <select value={form.emi_end_month} onChange={e => setForm(f => ({ ...f, emi_end_month: e.target.value }))} className="h-11 rounded-xl border border-input bg-background px-3 text-sm w-full">
                    <option value="">—</option>
                    {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </Field>
                <Field label="End year">
                  <Input type="number" min="2020" max="2099" value={form.emi_end_year} onChange={e => setForm(f => ({ ...f, emi_end_year: e.target.value }))} className="h-11 rounded-xl" />
                </Field>
              </div>
            </div>
          )}

          <Field label="Notes (optional)">
            <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-11 rounded-xl" />
          </Field>

          {!isNew && (
            <button onClick={() => setForm(f => ({ ...f, is_settled: !f.is_settled }))} className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-muted/40 active:scale-[0.98] transition">
              <span className="text-sm font-medium">Settled</span>
              {form.is_settled ? <CheckCircle2 className={`w-5 h-5 ${accent}`} /> : <Circle className="w-5 h-5 text-muted-foreground" />}
            </button>
          )}

          <div className="flex gap-2 pt-1">
            <Button onClick={() => save.mutate()} disabled={!form.person_name.trim() || !form.amount} className="flex-1 h-12 rounded-2xl gap-2">
              <Save className="w-5 h-5" /> {isNew ? 'Save' : 'Update'}
            </Button>
            {!isNew && (
              <Button variant="destructive" className="h-12 rounded-2xl px-4" onClick={() => setAmtDialog('delete' as never)}>
                <Trash2 className="w-5 h-5" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {!isNew && (historyQ.data?.length ?? 0) > 0 && (
        <Card className="border-0 shadow-md rounded-3xl">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">History</p>
              <span className="text-[11px] text-muted-foreground">{historyQ.data!.length} entries</span>
            </div>
            <div className="divide-y divide-border/40 rounded-2xl bg-muted/30 overflow-hidden">
              {historyQ.data!.map((h) => (
                <div key={h.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex w-6 h-6 rounded-full items-center justify-center text-white ${h.kind === 'add' ? 'bg-emerald-500' : 'bg-[#065F46]'}`}>
                      {h.kind === 'add' ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                    </span>
                    <div>
                      <p className="font-medium capitalize">{h.kind}</p>
                      <p className="text-[10px] text-muted-foreground">{new Date(h.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <p className={`font-semibold ${h.kind === 'add' ? 'text-emerald-600 dark:text-[#34D399]' : 'text-muted-foreground'}`}>
                    {h.kind === 'add' ? '+' : '-'}{currency.symbol}{Number(h.amount).toFixed(3)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <AmountDialog
        open={amtDialog === 'add' || amtDialog === 'withdraw'}
        onOpenChange={(o) => !o && setAmtDialog(null)}
        title={amtDialog === 'add' ? 'Add Amount' : 'Withdraw Amount'}
        symbol={currency.symbol}
        onSubmit={applyAdjust}
      />

      <ConfirmDialog
        open={amtDialog === ('delete' as never)}
        onOpenChange={(o) => !o && setAmtDialog(null)}
        title="Delete this entry?"
        description="This removes the ledger entry (you can undo this from Undo History)."
        confirmLabel="Delete"
        onConfirm={() => {
          setAmtDialog(null);
          remove.mutate();
        }}
      />
    </DetailPageShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
