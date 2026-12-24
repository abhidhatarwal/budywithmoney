import { useState } from 'react';
import { useOutgoing } from '@/hooks/useBudgetData';
import { useCustomLedgers, PROTECTED_OUT } from '@/hooks/useCustomLedgers';
import { useMonthYear } from '@/contexts/MonthYearContext';
import CashflowView from '@/components/CashflowView';
import type { EntryDetailValue } from '@/components/EntryDetailDialog';
import { toast } from 'sonner';

const OutgoingPage = () => {
  const { month, year } = useMonthYear();
  const { data: rows, isLoading, upsert, remove } = useOutgoing(month, year);
  const customLedgers = useCustomLedgers('out');
  const [includeEmi, setIncludeEmi] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bwm_include_emi') === '1';
    } catch {
      return false;
    }
  });

  const toggleIncludeEmi = (next: boolean) => {
    setIncludeEmi(next);
    try {
      localStorage.setItem('bwm_include_emi', next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  const handleSave = (next: EntryDetailValue) => {
    const dup = (rows || []).some(
      (r) => r.id !== next.id && r.category.trim().toLowerCase() === next.name.trim().toLowerCase(),
    );
    if (dup) {
      toast.error(`A category named "${next.name}" already exists.`);
      return;
    }
    if (next.id) upsert.mutate({ id: next.id, category: next.name, amount: next.amount });
    else upsert.mutate({ category: next.name, amount: next.amount });
  };

  return (
    <CashflowView
      side="out"
      title="Outgoing"
      itemNoun="Category"
      items={(rows || []).map((r) => ({ id: r.id, name: r.category, amount: Number(r.amount) }))}
      isLoading={isLoading}
      protectedNames={PROTECTED_OUT}
      ledgers={customLedgers.data || []}
      onSaveItem={handleSave}
      onDeleteItem={(id) => remove.mutate(id)}
      onCreateLedger={(name, onSuccess) => customLedgers.add.mutate(name, { onSuccess })}
      createLedgerPending={customLedgers.add.isPending}
      includeEmi={includeEmi}
      onToggleIncludeEmi={toggleIncludeEmi}
    />
  );
};

export default OutgoingPage;
