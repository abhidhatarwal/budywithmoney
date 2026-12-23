import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useTransactions, useSalaryBudget, useOutgoing, useIncoming } from '@/hooks/useBudgetData';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Filter, Camera, Receipt, Users, ChevronRight, Inbox, Sparkles, MapPin } from 'lucide-react';
import ReceiptScanner from '@/components/ReceiptScanner';
import DatePickerField from '@/components/DatePickerField';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';


const PAYMENT_METHODS = ['Cash', 'Card', 'UPI', 'Bank Transfer'];

const TransactionsPage = () => {
  const nav = useNavigate();
  const { month, year, label, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { data: transactions, isLoading, add } = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const { data: categories } = useSalaryBudget(month, year);
  const { data: outgoingRows } = useOutgoing(month, year);
  const { data: incomingRows } = useIncoming(month, year);
  const { formatAmount } = useCurrency();
  const { features } = useBetaFeatures();
  const [scanOpen, setScanOpen] = useState(false);

  const [filterCategory, setFilterCategory] = useState('all');
  const [filterMethod, setFilterMethod] = useState('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterAmountMin, setFilterAmountMin] = useState('');
  const [filterAmountMax, setFilterAmountMax] = useState('');
  const [filterDeductFrom, setFilterDeductFrom] = useState('all');
  const [filterToBePaid, setFilterToBePaid] = useState('all');
  const [filterSearch, setFilterSearch] = useState('');
  const [filterSort, setFilterSort] = useState('date_desc');
  const [showFilters, setShowFilters] = useState(false);
  const [receiptView, setReceiptView] = useState<string | null>(null);

  const handleReceiptSave = async (data: any) => add.mutate(data);

  let filtered = transactions || [];
  if (filterCategory !== 'all') filtered = filtered.filter(t => t.category_name === filterCategory);
  if (filterMethod !== 'all') filtered = filtered.filter(t => t.payment_method === filterMethod);
  if (filterDateFrom) filtered = filtered.filter(t => t.date >= filterDateFrom);
  if (filterDateTo) filtered = filtered.filter(t => t.date <= filterDateTo);
  if (filterAmountMin) filtered = filtered.filter(t => Number(t.amount) >= Number(filterAmountMin));
  if (filterAmountMax) filtered = filtered.filter(t => Number(t.amount) <= Number(filterAmountMax));
  if (filterDeductFrom !== 'all') filtered = filtered.filter(t => (t.deduct_from_id || '') === filterDeductFrom);
  if (filterToBePaid !== 'all') filtered = filtered.filter(t => (t.to_be_paid_id || '') === filterToBePaid);
  if (filterSearch) {
    const q = filterSearch.toLowerCase();
    filtered = filtered.filter(t =>
      t.category_name.toLowerCase().includes(q) ||
      (t.notes || '').toLowerCase().includes(q) ||
      (t.payment_method || '').toLowerCase().includes(q));
  }
  filtered = [...filtered].sort((a, b) => {
    if (filterSort === 'date_asc') return a.date.localeCompare(b.date);
    if (filterSort === 'date_desc') return b.date.localeCompare(a.date);
    if (filterSort === 'amount_asc') return Number(a.amount) - Number(b.amount);
    if (filterSort === 'amount_desc') return Number(b.amount) - Number(a.amount);
    return 0;
  });

  const total = filtered.reduce((s, t) => s + Number(t.amount), 0);

  const clearFilters = () => {
    setFilterCategory('all'); setFilterMethod('all'); setFilterDateFrom(''); setFilterDateTo('');
    setFilterAmountMin(''); setFilterAmountMax(''); setFilterDeductFrom('all'); setFilterToBePaid('all');
    setFilterSearch(''); setFilterSort('date_desc');
  };
  const hasFilters = filterCategory !== 'all' || filterMethod !== 'all' || filterDateFrom || filterDateTo
    || filterAmountMin || filterAmountMax || filterDeductFrom !== 'all' || filterToBePaid !== 'all'
    || filterSearch || filterSort !== 'date_desc';

  if (isLoading) return <div className="flex justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Transactions</h1>
          <Badge variant="secondary" className="text-[10px] mt-1">{label}</Badge>
        </div>
        <button onClick={() => setShowFilters(!showFilters)} className="text-muted-foreground hover:text-foreground transition-all active:scale-90 p-1.5 rounded-full hover:bg-muted/50" title="Filters">
          <Filter className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className={`grid ${features.scanReceipt ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
        <Button onClick={() => nav('/transactions/new')} className="h-16 flex-col gap-1.5 bg-gradient-to-br from-[#065F46] to-[#10B981] hover:opacity-95 text-white rounded-2xl shadow-lg transition-all duration-300 active:scale-95">
          <Plus className="w-6 h-6" />
          <span className="text-xs font-semibold">Add Transaction</span>
        </Button>
        {features.scanReceipt && (
          <Button onClick={() => nav('/transactions/scan')} className="h-16 flex-col gap-1.5 bg-gradient-to-br from-[#10B981] to-[#34D399] hover:opacity-95 text-[#065F46] font-bold rounded-2xl shadow-lg transition-all duration-300 active:scale-95">
            <Camera className="w-6 h-6" />
            <span className="text-xs font-semibold">Scan Receipt</span>
          </Button>
        )}
      </div>

      {features.splitRecords && (
        <button onClick={() => nav('/splits')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-[#065F46]/12 via-[#10B981]/10 to-[#34D399]/15 dark:from-[#065F46]/25 dark:to-[#10B981]/20 active:scale-[0.98] transition flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow"><Users className="w-5 h-5 text-white" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">Split Records</p>
            <p className="text-[11px] text-muted-foreground">Track who owes whom · kept separate from dashboard</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
      )}

      {features.trips && (
        <button onClick={() => nav('/trips')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-[#10B981]/15 via-[#34D399]/12 to-[#065F46]/12 dark:from-[#065F46]/25 dark:to-[#10B981]/20 active:scale-[0.98] transition flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#10B981] to-[#34D399] flex items-center justify-center shadow"><MapPin className="w-5 h-5 text-[#065F46]" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">Trips</p>
            <p className="text-[11px] text-muted-foreground">Group trip ledger · expenses, splits & settlements</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
      )}

      {features.unsettledInbox && <UnsettledCount />}

      {features.pasteParse && (
        <button onClick={() => nav('/share-receive')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-[#065F46]/12 to-[#34D399]/15 dark:from-[#065F46]/25 dark:to-[#10B981]/20 active:scale-[0.98] transition flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#34D399] flex items-center justify-center shadow">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">Paste &amp; Parse</p>
            <p className="text-[11px] text-muted-foreground">Paste a bank SMS / UPI text — AI adds it as unsettled</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
      )}







      {showFilters && (
        <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-[#10B981]/10 dark:to-[#065F46]/15">
          <CardContent className="p-3 space-y-2">
            <Input placeholder="Search…" value={filterSearch} onChange={e => setFilterSearch(e.target.value)} className="h-9 text-xs" />
            <div className="grid grid-cols-2 gap-2 min-w-0">
              <FilterBlock label="Category">
                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {categories?.map(c => <SelectItem key={c.id} value={c.source}>{c.source}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FilterBlock>
              <FilterBlock label="Payment Method">
                <Select value={filterMethod} onValueChange={setFilterMethod}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {PAYMENT_METHODS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FilterBlock>
              <FilterBlock label="Deducted From">
                <Select value={filterDeductFrom} onValueChange={setFilterDeductFrom}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {incomingRows?.map(r => <SelectItem key={r.id} value={r.id}>{r.source}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FilterBlock>
              <FilterBlock label="To Be Paid">
                <Select value={filterToBePaid} onValueChange={setFilterToBePaid}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {outgoingRows?.map(r => <SelectItem key={r.id} value={r.id}>{r.category}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FilterBlock>
              <FilterBlock label="Date From">
                <DatePickerField value={filterDateFrom} onChange={setFilterDateFrom} placeholder="Any" />
              </FilterBlock>
              <FilterBlock label="Date To">
                <DatePickerField value={filterDateTo} onChange={setFilterDateTo} placeholder="Any" />
              </FilterBlock>
              <FilterBlock label="Min Amount">
                <Input type="number" value={filterAmountMin} onChange={e => setFilterAmountMin(e.target.value)} className="h-9 text-xs" />
              </FilterBlock>
              <FilterBlock label="Max Amount">
                <Input type="number" value={filterAmountMax} onChange={e => setFilterAmountMax(e.target.value)} className="h-9 text-xs" />
              </FilterBlock>
              <div className="col-span-2">
                <label className="text-xs text-muted-foreground">Sort</label>
                <Select value={filterSort} onValueChange={setFilterSort}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date_desc">Date (newest first)</SelectItem>
                    <SelectItem value="date_asc">Date (oldest first)</SelectItem>
                    <SelectItem value="amount_desc">Amount (high → low)</SelectItem>
                    <SelectItem value="amount_asc">Amount (low → high)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {hasFilters && (
              <Button variant="ghost" size="sm" className="text-xs w-full" onClick={clearFilters}>Clear Filters</Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-0 shadow-sm overflow-hidden bg-gradient-to-br from-card via-card to-[#10B981]/10 dark:to-[#065F46]/15">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground">No transactions yet. Add one or scan a receipt!</p>
          ) : (
            <div className="divide-y divide-border">
              {filtered.map(tx => (
                <div key={tx.id} className="p-3 flex items-center gap-3 hover:bg-muted/30 transition-all duration-200 cursor-pointer active:bg-muted/50" onClick={() => nav(`/transactions/${tx.id}`)}>
                  {tx.receipt_image_url && (
                    <button onClick={e => { e.stopPropagation(); setReceiptView(tx.receipt_image_url!); }} className="shrink-0">
                      <Receipt className="w-4 h-4 text-primary" />
                    </button>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground truncate">{tx.category_name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {tx.date} · {tx.payment_method}
                      {tx.deduct_from_name ? ` · from ${tx.deduct_from_name}` : ''}
                      {tx.to_be_paid_name ? ` · → ${tx.to_be_paid_name}` : ''}
                    </p>
                  </div>
                  <p className="font-semibold text-foreground whitespace-nowrap">{formatAmount(Number(Number(tx.amount).toFixed(3)))}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {filtered.length > 0 && (
        <div className="text-right text-sm font-semibold text-foreground">Total: {formatAmount(total)}</div>
      )}

      <ReceiptScanner open={scanOpen} onOpenChange={setScanOpen} categories={categories || []} incomingRows={incomingRows || []} outgoingRows={outgoingRows || []} onSave={handleReceiptSave} />

      <Dialog open={!!receiptView} onOpenChange={() => setReceiptView(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Receipt</DialogTitle></DialogHeader>
          {receiptView && <img src={receiptView} alt="Receipt" className="w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

function FilterBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label className="text-xs text-muted-foreground block mb-1">{label}</label>
      {children}
    </div>
  );
}

function UnsettledCount() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ['unsettled_count', user?.id],
    queryFn: async () => {
      const { count, error } = await supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('is_unsettled', true);
      if (error) return 0;
      return count || 0;
    },
    enabled: !!user,
  });
  const n = data || 0;
  return (
    <button onClick={() => nav('/transactions/inbox')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-[#065F46]/12 via-[#10B981]/10 to-[#34D399]/15 dark:from-[#065F46]/25 dark:to-[#10B981]/20 active:scale-[0.98] transition flex items-center gap-3">
      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow relative">
        <Inbox className="w-5 h-5 text-white" />
        {n > 0 && <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#34D399] text-[#065F46] text-[10px] font-bold flex items-center justify-center">{n}</span>}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold">Unsettled Inbox</p>
        <p className="text-[11px] text-muted-foreground">{n === 0 ? 'Shared transactions land here' : `${n} awaiting a category`}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-muted-foreground" />
    </button>
  );
}

export default TransactionsPage;
