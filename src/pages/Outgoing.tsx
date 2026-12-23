import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOutgoing } from '@/hooks/useBudgetData';
import { useCustomLedgers, PROTECTED_OUT, isEmiLedger } from '@/hooks/useCustomLedgers';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Plus, ChevronRight, BookOpen, Lock, CreditCard, CheckCircle2 } from 'lucide-react';
import EntryDetailDialog, { type EntryDetailValue } from '@/components/EntryDetailDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getFlag } from '@/lib/ledgerMonthFlags';


const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function useCustomLedgerTotals(start: Date, end: Date, excludeIds: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['custom_ledger_totals', user?.id, fmt(start), fmt(end)],
    queryFn: async () => {
      const { data, error } = await supabase.from('ledger_entries' as any)
        .select('custom_ledger_id, amount, is_settled')
        .gte('date', fmt(start)).lt('date', fmt(end))
        .not('custom_ledger_id', 'is', null);
      if (error) throw error;
      const map: Record<string, number> = {};
      for (const r of (data as any[])) {
        if (r.is_settled) continue;
        map[r.custom_ledger_id] = (map[r.custom_ledger_id] || 0) + Number(r.amount);
      }
      return map;
    },
    enabled: !!user,
  });
}

// EMI sum across ALL entries (recurring — every month shows the same recurring EMIs)
function useEmiTotal(ledgerId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['emi_total', user?.id, ledgerId],
    queryFn: async () => {
      if (!ledgerId) return 0;
      const { data, error } = await supabase.from('ledger_entries' as any)
        .select('amount, is_settled').eq('custom_ledger_id', ledgerId);
      if (error) throw error;
      return (data as any[]).reduce((s, r) => s + (r.is_settled ? 0 : Number(r.amount)), 0);
    },
    enabled: !!user && !!ledgerId,
  });
}

const OutgoingPage = () => {
  const navigate = useNavigate();
  const { month, year, label, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { data: rows, isLoading, upsert, remove } = useOutgoing(month, year);
  const winStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const winEnd = useCycle && salaryDate ? cycleEnd : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
  const customLedgers = useCustomLedgers('out');
  const customsArr = customLedgers.data || [];
  const emiLedger = customsArr.find(l => isEmiLedger(l.name));
  const customTotals = useCustomLedgerTotals(winStart, winEnd, emiLedger ? [emiLedger.id] : []);
  const emiTotal = useEmiTotal(emiLedger?.id);
  const { formatAmount } = useCurrency();

  const [detail, setDetail] = useState<EntryDetailValue | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [includeEmi, setIncludeEmi] = useState<boolean>(() => {
    try { return localStorage.getItem('bwm_include_emi') === '1'; } catch { return false; }
  });
  const toggleIncludeEmi = (v: boolean) => {
    setIncludeEmi(v);
    try { localStorage.setItem('bwm_include_emi', v ? '1' : '0'); } catch { /* ignore */ }
  };

  const openRow = (row: any) => {
    setActiveId(row.id);
    setDetail({ id: row.id, name: row.category, amount: Number(row.amount) });
    setDetailOpen(true);
  };
  const openAdd = () => { setActiveId(null); setDetail({ name: '', amount: 0 }); setDetailOpen(true); };

  const handleSave = (next: EntryDetailValue) => {
    const dup = (rows || []).some(r => r.id !== next.id && r.category.trim().toLowerCase() === next.name.trim().toLowerCase());
    if (dup) { toast.error(`A category named "${next.name}" already exists.`); return; }
    if (next.id) upsert.mutate({ id: next.id, category: next.name, amount: next.amount });
    else upsert.mutate({ category: next.name, amount: next.amount });
  };
  const handleDelete = () => { if (activeId) remove.mutate(activeId); };

  const handleCreateLedger = () => {
    const n = newName.trim();
    if (!n) return;
    customLedgers.add.mutate(n, { onSuccess: () => { setNewName(''); setCreateOpen(false); } });
  };

  const nonEmiLedgers = customsArr.filter(l => !isEmiLedger(l.name));
  const nonEmiLedgersTotal = nonEmiLedgers.reduce((s, l) => s + (customTotals.data?.[l.id] || 0), 0);
  const baseTotal = rows?.reduce((s, r) => s + Number(r.amount), 0) || 0;
  const grandTotal = baseTotal + nonEmiLedgersTotal + (includeEmi ? (emiTotal.data || 0) : 0);

  if (isLoading) return <div className="flex justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Outgoing</h1>
          <Badge variant="secondary" className="text-[10px] mt-1">{label}</Badge>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)} className="rounded-xl gap-1">
            <BookOpen className="w-4 h-4" /> Ledger
          </Button>
          <Button size="sm" onClick={openAdd} className="rounded-xl"><Plus className="w-4 h-4 mr-1" /> Category</Button>
        </div>
      </div>

      <Card className="border-0 shadow-md overflow-hidden bg-gradient-to-br from-card via-card to-[#10B981]/10 dark:to-[#065F46]/15 rounded-2xl">
        <CardContent className="p-0">
          <div className="grid grid-cols-12 gap-2 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-[#10B981]/5 border-b border-border/60">
            <div className="col-span-7">Category</div>
            <div className="col-span-4 text-right">Amount</div>
            <div className="col-span-1"></div>
          </div>
          <div className="divide-y divide-border/60">
            {rows?.map(row => (
              <button key={row.id} onClick={() => openRow(row)}
                className="w-full grid grid-cols-12 gap-2 px-3 py-3 hover:bg-[#10B981]/5 active:scale-[0.99] text-left items-center">
                <div className="col-span-7 min-w-0"><p className="text-sm font-semibold text-foreground truncate">{row.category}</p></div>
                <div className="col-span-4 text-right text-sm font-semibold text-foreground">{formatAmount(Number(row.amount))}</div>
                <div className="col-span-1 flex justify-end"><ChevronRight className="w-4 h-4 text-muted-foreground" /></div>
              </button>
            ))}
            {nonEmiLedgers.map(cl => {
              const isProtected = PROTECTED_OUT.some(p => p.toLowerCase() === cl.name.toLowerCase());
              const settled = getFlag('settled', cl.id, year, month);
              return (
                <button key={cl.id} onClick={() => navigate(`/outgoing/ledger/${cl.id}`)}
                  className={`w-full grid grid-cols-12 gap-2 px-3 py-3 hover:bg-[#10B981]/5 active:scale-[0.99] text-left items-center ${settled ? 'opacity-60' : ''}`}>
                  <div className="col-span-7 min-w-0 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#065F46] dark:text-[#34D399] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate flex items-center gap-1.5">
                        {settled && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 fill-emerald-500/20" />}
                        <span className="truncate">{cl.name}</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                        {isProtected && <Lock className="w-2.5 h-2.5" />}
                        {settled ? 'Settled for this month' : (isProtected ? 'Default ledger' : 'Custom ledger')}
                      </p>
                    </div>
                  </div>
                  <div className="col-span-4 text-right text-sm font-semibold text-rose-600">{formatAmount(customTotals.data?.[cl.id] || 0)}</div>
                  <div className="col-span-1 flex justify-end"><ChevronRight className="w-4 h-4 text-muted-foreground" /></div>
                </button>
              );
            })}
            {emiLedger && (() => {
              const settled = getFlag('settled', emiLedger.id, year, month);
              return (
              <button onClick={() => navigate(`/outgoing/ledger/${emiLedger.id}`)}
                className={`w-full grid grid-cols-12 gap-2 px-3 py-3 hover:bg-[#10B981]/10 active:scale-[0.99] text-left items-center bg-[#10B981]/5 ${settled ? 'opacity-60' : ''}`}>
                <div className="col-span-7 min-w-0 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#065F46] dark:text-[#34D399] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate flex items-center gap-1.5">
                      {settled && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 fill-emerald-500/20" />}
                      <span className="truncate">EMIs</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground">{settled ? 'Settled for this month' : 'Recurring · synced across months'}</p>
                  </div>
                </div>
                <div className="col-span-4 text-right text-sm font-semibold text-rose-600">{formatAmount(emiTotal.data || 0)}</div>
                <div className="col-span-1 flex justify-end"><ChevronRight className="w-4 h-4 text-muted-foreground" /></div>
              </button>
              );
            })()}

          </div>
          <div className="grid grid-cols-12 gap-2 px-3 py-3 bg-[#10B981]/10 border-t border-border/60 text-sm font-bold">
            <div className="col-span-7 text-foreground">Total Outgoing {includeEmi && emiLedger ? '(incl. EMIs)' : ''}</div>
            <div className="col-span-4 text-right text-foreground">{formatAmount(grandTotal)}</div>
            <div className="col-span-1"></div>
          </div>
          {emiLedger && (
            <div className="flex items-center justify-between px-3 py-2.5 bg-[#10B981]/5 border-t border-border/60 text-xs">
              <span className="text-muted-foreground">Include EMIs in Outgoing total</span>
              <Switch checked={includeEmi} onCheckedChange={toggleIncludeEmi} />
            </div>
          )}
        </CardContent>
      </Card>

      <EntryDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        kind="outgoing"
        value={detail}
        onSave={handleSave}
        onDelete={activeId ? handleDelete : undefined}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader><DialogTitle>New Custom Ledger</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Ledger name" value={newName} onChange={e => setNewName(e.target.value)} />
            <Button onClick={handleCreateLedger} className="w-full">Create</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OutgoingPage;
