import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useTransactions, type Transaction } from '@/hooks/useBudgetData';
import DetailPageShell from '@/components/DetailPageShell';
import { Button } from '@/components/ui/button';
import { Calendar, CreditCard, FileText, Pencil, Receipt, Tag, Trash2, ArrowRight, ArrowLeftRight } from 'lucide-react';
import { toast } from 'sonner';

export default function TransactionDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { month, year, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { remove } = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const { formatAmount } = useCurrency();
  const [tx, setTx] = useState<Transaction | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('transactions').select('*').eq('id', id!).maybeSingle();
      if (data) setTx(data as Transaction);
    })();
  }, [id]);

  if (!tx) return <DetailPageShell title="Transaction" closeTo="/transactions"><p className="text-center text-muted-foreground p-8">Loading…</p></DetailPageShell>;

  const handleDelete = async () => {
    await remove.mutateAsync(tx.id);
    toast.success('Transaction deleted');
    nav('/transactions', { replace: true });
  };

  return (
    <DetailPageShell title="Transaction" closeTo="/transactions">
      <div className="rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/10 to-[#34D399]/15 p-6 text-center border border-border/40">
        <p className="text-xs text-muted-foreground uppercase tracking-wide">{tx.category_name}</p>
        <p className="text-4xl font-bold mt-2">{formatAmount(Number(tx.amount))}</p>
        <p className="text-xs text-muted-foreground mt-1">{tx.date}</p>
      </div>

      <div className="rounded-2xl border border-border/50 divide-y divide-border/50 bg-card">
        <Row icon={Tag} label="Category" value={tx.category_name} />
        <Row icon={Calendar} label="Date" value={tx.date} />
        <Row icon={CreditCard} label="Payment Method" value={tx.payment_method} />
        {tx.deduct_from_name && <Row icon={ArrowLeftRight} label="Deducted From" value={tx.deduct_from_name} />}
        {tx.to_be_paid_name && <Row icon={ArrowRight} label="To Be Paid" value={tx.to_be_paid_name} />}
        {tx.notes && <Row icon={FileText} label="Notes" value={tx.notes} />}
      </div>

      {tx.receipt_image_url && (
        <div className="rounded-2xl overflow-hidden border border-border/50">
          <div className="flex items-center gap-2 p-3 bg-muted/30 text-xs"><Receipt className="w-4 h-4" /> Receipt</div>
          <img src={tx.receipt_image_url} alt="Receipt" className="w-full" />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <Button onClick={() => nav(`/transactions/${tx.id}/edit`)} className="h-14 rounded-2xl gap-2 text-base font-semibold text-white bg-gradient-to-r from-[#065F46] to-[#10B981] active:scale-95">
          <Pencil className="w-5 h-5" /> Edit
        </Button>
        <Button onClick={() => setConfirm(true)} variant="destructive" className="h-14 rounded-2xl gap-2 text-base font-semibold active:scale-95">
          <Trash2 className="w-5 h-5" /> Delete
        </Button>
      </div>

      {confirm && (
        <div className="rounded-2xl border border-destructive/30 p-4 space-y-3 bg-destructive/5">
          <p className="text-sm">Delete this transaction permanently?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Yes, delete</Button>
          </div>
        </div>
      )}
    </DetailPageShell>
  );
}

function Row({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 p-3">
      <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="text-sm font-medium truncate">{value}</p>
      </div>
    </div>
  );
}
