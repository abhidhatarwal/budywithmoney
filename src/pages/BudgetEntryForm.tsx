import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSalaryBudget, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import DetailPageShell from '@/components/DetailPageShell';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';

export default function BudgetEntryForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const editing = !!id && id !== 'new';
  const { month, year } = useMonthYear();
  const { data: rows, upsert, remove } = useSalaryBudget(month, year);
  const { data: transactions } = useTransactions(month, year);
  const actualMap = useActualByCategory(transactions);
  const { currency, formatAmount } = useCurrency();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const row = rows?.find(r => r.id === id);
    if (row) { setName(row.source); setAmount(String(row.planned)); }
  }, [editing, id, rows]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const dup = (rows || []).some(r => r.id !== id && r.source.trim().toLowerCase() === name.trim().toLowerCase());
    if (dup) return toast.error(`A category "${name}" already exists.`);
    if (editing) upsert.mutate({ id, source: name, planned: Number(Number(amount).toFixed(3)) });
    else upsert.mutate({ source: name, planned: Number(Number(amount).toFixed(3)) });
    nav('/budget', { replace: true });
  };

  const handleDelete = () => {
    if (!editing) return;
    setConfirmDelete(true);
  };

  const actual = editing ? (actualMap[name] || 0) : 0;
  const variance = Number(amount || 0) - actual;

  return (
    <DetailPageShell
      title={editing ? 'Edit Category' : 'Add Category'}
      closeTo="/budget"
      rightSlot={editing ? (
        <button onClick={handleDelete} className="p-2 text-destructive hover:bg-destructive/10 rounded-full active:scale-90 transition">
          <Trash2 className="w-5 h-5" />
        </button>
      ) : undefined}
    >
      <form onSubmit={submit} className="space-y-4">
        {editing && (
          <div className="rounded-2xl bg-gradient-to-br from-[#065F46]/10 to-[#10B981]/10 p-4 border border-border/40 grid grid-cols-2 gap-3 text-center">
            <div><p className="text-[10px] uppercase text-muted-foreground">Spent</p><p className="text-base font-bold">{formatAmount(actual)}</p></div>
            <div><p className="text-[10px] uppercase text-muted-foreground">Variance</p><p className={`text-base font-bold ${variance < 0 ? 'text-muted-foreground' : 'text-emerald-500'}`}>{formatAmount(variance)}</p></div>
          </div>
        )}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Category</label>
          <Input value={name} onChange={e => setName(e.target.value)} required placeholder="e.g. Groceries" className="h-11" />
        </div>
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Planned ({currency.symbol})</label>
          <Input type="number" inputMode="decimal" step="0.001" min="0" value={amount} onChange={e => setAmount(e.target.value)} required className="h-11" />
        </div>
        <Button type="submit" className="w-full h-12 rounded-2xl text-base font-semibold bg-gradient-to-r from-[#065F46] to-[#10B981] text-white">
          {editing ? 'Save Changes' : 'Add Category'}
        </Button>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this category?"
        description="This removes the planned category from this month's budget."
        confirmLabel="Delete"
        onConfirm={() => {
          setConfirmDelete(false);
          if (id) remove.mutate(id);
          nav('/budget', { replace: true });
        }}
      />
    </DetailPageShell>
  );
}
