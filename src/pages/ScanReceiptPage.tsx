import { useNavigate } from 'react-router-dom';
import DetailPageShell from '@/components/DetailPageShell';
import ReceiptScanner from '@/components/ReceiptScanner';
import { useSalaryBudget, useIncoming, useOutgoing, useTransactions } from '@/hooks/useBudgetData';
import { useMonthYear } from '@/contexts/MonthYearContext';

export default function ScanReceiptPage() {
  const nav = useNavigate();
  const { month, year, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { data: categories } = useSalaryBudget(month, year);
  const { data: incomingRows } = useIncoming(month, year);
  const { data: outgoingRows } = useOutgoing(month, year);
  const { add } = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);

  return (
    <DetailPageShell title="Scan Receipt" closeTo="/transactions">
      <ReceiptScanner
        open
        inline
        onOpenChange={(v) => { if (!v) nav('/transactions'); }}
        categories={categories || []}
        incomingRows={incomingRows || []}
        outgoingRows={outgoingRows || []}
        onSave={async (data) => { await add.mutateAsync(data as any); nav('/transactions'); }}
      />
    </DetailPageShell>
  );
}
