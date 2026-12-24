import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTransactions, useSalaryBudget, type Transaction } from '@/hooks/useBudgetData';
import { useCurrency, CURRENCIES } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useCustomLedgers } from '@/hooks/useCustomLedgers';
import { getFlag } from '@/lib/ledgerMonthFlags';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DetailPageShell from '@/components/DetailPageShell';
import DatePickerField from '@/components/DatePickerField';
import { Check } from 'lucide-react';
import { toast } from 'sonner';

const PAYMENT_METHODS = ['Cash', 'Card', 'UPI', 'Bank Transfer'];

export default function TransactionFormPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const editing = !!id;
  const { month, year, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { add, update } = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const { data: categories } = useSalaryBudget(month, year);
  const { user } = useAuth();
  const inLedgers = useCustomLedgers('in');
  const outLedgers = useCustomLedgers('out');

  // Date window for this month/cycle — used to scope ledger entries
  const winStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const winEnd = useCycle && salaryDate ? cycleEnd : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
  const fmtD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const startStr = fmtD(winStart);
  const endStr = fmtD(winEnd);

  // Bank Accounts + Vouchers entries (for "Deduct From") — current month only
  const deductLedgerIds = (inLedgers.data || [])
    .filter(l => ['bank accounts', 'vouchers'].includes(l.name.toLowerCase()) && !getFlag('removed', l.id, year, month))
    .map(l => ({ id: l.id, name: l.name }));
  // Credit Card Bills entries (for "To Be Paid") — current month only
  const paidLedgerIds = (outLedgers.data || [])
    .filter(l => ['credit card bills'].includes(l.name.toLowerCase()) && !getFlag('removed', l.id, year, month))
    .map(l => ({ id: l.id, name: l.name }));

  const { data: deductEntries } = useQuery({
    queryKey: ['tx_form_deduct_entries', user?.id, deductLedgerIds.map(l => l.id).join(','), startStr, endStr],
    queryFn: async () => {
      if (deductLedgerIds.length === 0) return [];
      const { data, error } = await supabase.from('ledger_entries' as any)
        .select('id, person_name, amount, custom_ledger_id')
        .in('custom_ledger_id', deductLedgerIds.map(l => l.id))
        .gte('date', startStr).lt('date', endStr);
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user && deductLedgerIds.length > 0,
  });

  const { data: paidEntries } = useQuery({
    queryKey: ['tx_form_paid_entries', user?.id, paidLedgerIds.map(l => l.id).join(','), startStr, endStr],
    queryFn: async () => {
      if (paidLedgerIds.length === 0) return [];
      const { data, error } = await supabase.from('ledger_entries' as any)
        .select('id, person_name, amount, custom_ledger_id')
        .in('custom_ledger_id', paidLedgerIds.map(l => l.id))
        .gte('date', startStr).lt('date', endStr);
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user && paidLedgerIds.length > 0,
  });

  const ledgerName = (id: string, list: { id: string; name: string }[]) => list.find(l => l.id === id)?.name || '';
  const { currency } = useCurrency();

  const [form, setForm] = useState({
    category_id: '', category_name: '',
    date: new Date().toISOString().split('T')[0],
    amount: '', payment_method: 'Cash', notes: '', tx_currency: currency.code,
    deduct_from_id: '', deduct_from_name: '',
    to_be_paid_id: '', to_be_paid_name: '',
  });
  const [original, setOriginal] = useState<Transaction | null>(null);

  useEffect(() => {
    if (!editing) return;
    (async () => {
      const { data } = await supabase.from('transactions').select('*').eq('id', id!).maybeSingle();
      if (data) {
        setOriginal(data as Transaction);
        setForm({
          category_id: (data.category_id as string) || '',
          category_name: data.category_name,
          date: data.date,
          amount: String(data.amount),
          payment_method: data.payment_method,
          notes: data.notes || '',
          tx_currency: currency.code,
          deduct_from_id: (data as any).deduct_from_id || '',
          deduct_from_name: (data as any).deduct_from_name || '',
          to_be_paid_id: (data as any).to_be_paid_id || '',
          to_be_paid_name: (data as any).to_be_paid_name || '',
        });
      }
    })();
  }, [editing, id, currency.code]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.category_name) return toast.error('Pick a category');
    const amount = Number(Number(form.amount).toFixed(3));
    const payload: any = {
      category_id: form.category_id || null,
      category_name: form.category_name,
      date: form.date,
      amount,
      payment_method: form.payment_method,
      notes: form.notes || null,
      deduct_from_id: form.deduct_from_id || null,
      deduct_from_name: form.deduct_from_name || null,
      to_be_paid_id: form.to_be_paid_id || null,
      to_be_paid_name: form.to_be_paid_name || null,
    };
    if (editing && original) {
      await update.mutateAsync({ ...payload, id: original.id });
      nav(`/transactions/${original.id}`, { replace: true });
    } else {
      await add.mutateAsync(payload);
      nav('/transactions', { replace: true });
    }
  };

  const txSymbol = CURRENCIES.find(c => c.code === form.tx_currency)?.symbol || currency.symbol;

  return (
    <DetailPageShell
      title={editing ? 'Edit Transaction' : 'Add Transaction'}
      closeTo="/transactions"
      rightSlot={
        <button
          type="submit"
          form="tx-form"
          className="p-2 rounded-full bg-[#065F46] text-white hover:bg-[#065F46]/90 active:scale-90 transition shadow-md"
          aria-label="Save transaction"
        >
          <Check className="w-4 h-4" />
        </button>
      }
    >
      <form id="tx-form" onSubmit={handleSubmit} className="space-y-2">
        <div className="rounded-2xl bg-gradient-to-br from-[#065F46]/10 via-[#10B981]/10 to-[#34D399]/15 p-2 border border-border/40">
          <div className="flex items-center justify-center gap-2">
            <span className="text-2xl font-bold text-muted-foreground">{txSymbol}</span>
            <Input
              type="number" inputMode="decimal" step="0.001" min="0" required
              value={form.amount}
              onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
              className="border-0 bg-transparent text-3xl font-bold text-center h-10 p-0 focus-visible:ring-0 shadow-none"
              placeholder="0.000"
            />
            <Select value={form.tx_currency} onValueChange={v => setForm(f => ({ ...f, tx_currency: v }))}>
              <SelectTrigger className="h-8 text-xs w-20 px-2"><SelectValue /></SelectTrigger>
              <SelectContent>{CURRENCIES.map(c => <SelectItem key={c.code} value={c.code}>{c.symbol} {c.code}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        <Field label="Category">
          <Select value={form.category_id} onValueChange={v => {
            const c = categories?.find(x => x.id === v);
            setForm(f => ({ ...f, category_id: v, category_name: c?.source || '' }));
          }}>
            <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Select category" /></SelectTrigger>
            <SelectContent>
              {categories?.map(c => <SelectItem key={c.id} value={c.id}>{c.source}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Date">
          <DatePickerField value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} className="h-10 text-sm" />
        </Field>

        <Field label="Payment Method">
          <Select value={form.payment_method} onValueChange={v => setForm(f => ({ ...f, payment_method: v }))}>
            <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>{PAYMENT_METHODS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </Field>

        <Field label="Deduct From">
          <div className="flex items-center gap-1">
            <Select
              value={form.deduct_from_id || undefined}
              onValueChange={v => {
                const r = deductEntries?.find(x => x.id === v);
                const lname = ledgerName(r?.custom_ledger_id, deductLedgerIds);
                setForm(f => ({ ...f, deduct_from_id: v, deduct_from_name: r ? `${lname}: ${r.person_name}` : '' }));
              }}
            >
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>
                {deductLedgerIds.map(l => {
                  const entries = (deductEntries || []).filter(e => e.custom_ledger_id === l.id);
                  if (entries.length === 0) return null;
                  return (
                    <div key={l.id}>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">{l.name}</div>
                      {entries.map(e => (
                        <SelectItem key={e.id} value={e.id}>{e.person_name} ({Number(e.amount).toFixed(2)})</SelectItem>
                      ))}
                    </div>
                  );
                })}
              </SelectContent>
            </Select>
            {form.deduct_from_id && (
              <button type="button" onClick={() => setForm(f => ({ ...f, deduct_from_id: '', deduct_from_name: '' }))} className="text-sm text-muted-foreground hover:text-foreground px-2">×</button>
            )}
          </div>
        </Field>

        <Field label="To Be Paid">
          <div className="flex items-center gap-1">
            <Select
              value={form.to_be_paid_id || undefined}
              onValueChange={v => {
                const r = paidEntries?.find(x => x.id === v);
                const lname = ledgerName(r?.custom_ledger_id, paidLedgerIds);
                setForm(f => ({ ...f, to_be_paid_id: v, to_be_paid_name: r ? `${lname}: ${r.person_name}` : '' }));
              }}
            >
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>
                {paidLedgerIds.map(l => {
                  const entries = (paidEntries || []).filter(e => e.custom_ledger_id === l.id);
                  if (entries.length === 0) return null;
                  return (
                    <div key={l.id}>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">{l.name}</div>
                      {entries.map(e => (
                        <SelectItem key={e.id} value={e.id}>{e.person_name} ({Number(e.amount).toFixed(2)})</SelectItem>
                      ))}
                    </div>
                  );
                })}
              </SelectContent>
            </Select>
            {form.to_be_paid_id && (
              <button type="button" onClick={() => setForm(f => ({ ...f, to_be_paid_id: '', to_be_paid_name: '' }))} className="text-sm text-muted-foreground hover:text-foreground px-2">×</button>
            )}
          </div>
        </Field>

        <Field label="Notes">
          <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-10 text-sm" placeholder="Optional" />
        </Field>

        <Button type="submit" className="w-full h-11 rounded-2xl text-sm font-semibold text-white bg-gradient-to-r from-[#065F46] to-[#10B981] hover:opacity-95 active:scale-95 transition">
          {editing ? 'Save Changes' : 'Add Transaction'}
        </Button>
      </form>
    </DetailPageShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5 min-w-0">
      <label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
