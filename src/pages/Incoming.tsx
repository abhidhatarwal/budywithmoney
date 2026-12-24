import { useIncoming } from '@/hooks/useBudgetData';
import { useCustomLedgers, PROTECTED_IN } from '@/hooks/useCustomLedgers';
import { useMonthYear } from '@/contexts/MonthYearContext';
import CashflowView from '@/components/CashflowView';
import type { EntryDetailValue } from '@/components/EntryDetailDialog';
import { toast } from 'sonner';

const IncomingPage = () => {
  const { month, year } = useMonthYear();
  const { data: rows, isLoading, upsert, remove } = useIncoming(month, year);
  const customLedgers = useCustomLedgers('in');

  const handleSave = (next: EntryDetailValue) => {
    const dup = (rows || []).some(
      (r) => r.id !== next.id && r.source.trim().toLowerCase() === next.name.trim().toLowerCase(),
    );
    if (dup) {
      toast.error(`A source named "${next.name}" already exists.`);
      return;
    }
    if (next.id) upsert.mutate({ id: next.id, source: next.name, amount: next.amount });
    else upsert.mutate({ source: next.name, amount: next.amount });
  };

  return (
    <CashflowView
      side="in"
      title="Incoming"
      itemNoun="Source"
      items={(rows || []).map((r) => ({ id: r.id, name: r.source, amount: Number(r.amount) }))}
      isLoading={isLoading}
      protectedNames={PROTECTED_IN}
      ledgers={customLedgers.data || []}
      onSaveItem={handleSave}
      onDeleteItem={(id) => remove.mutate(id)}
      onCreateLedger={(name, onSuccess) => customLedgers.add.mutate(name, { onSuccess })}
      createLedgerPending={customLedgers.add.isPending}
    />
  );
};

export default IncomingPage;
