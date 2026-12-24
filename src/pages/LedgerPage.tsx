import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ArrowLeft, Plus, Trash2, Save, X, ChevronRight, EyeOff, Repeat, CheckCircle2, FileDown } from 'lucide-react';
import { isEmiLedger, PROTECTED_IN, PROTECTED_OUT } from '@/hooks/useCustomLedgers';
import { getFlag, setFlag } from '@/lib/ledgerMonthFlags';
import { recordAction, type Op } from '@/lib/actionHistory';
import { pdfSafeText } from '@/lib/portfolioReport';
import ConfirmDialog from '@/components/ConfirmDialog';
import { toast } from 'sonner';

const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Side = 'in' | 'out';

export default function LedgerPage({ side }: { side: Side }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { formatAmount } = useCurrency();
  const { month, year, label, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const qc = useQueryClient();
  const [confirmDeleteLedger, setConfirmDeleteLedger] = useState(false);

  const winStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const winEnd = useCycle && salaryDate ? cycleEnd : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);

  const ledgerQ = useQuery({
    queryKey: ['custom_ledger_one', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('custom_ledgers' as any).select('*').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!id,
  });

  const ledgerName = ledgerQ.data?.name || 'Ledger';
  const isSynced = !!ledgerQ.data?.synced;
  const recurring = isEmiLedger(ledgerName);
  const protectedNames = side === 'in' ? PROTECTED_IN : PROTECTED_OUT;
  const isProtected = protectedNames.some(p => p.toLowerCase() === ledgerName.toLowerCase());
  const treatAsRecurring = recurring || isSynced;

  // Per-month flags (localStorage)
  const [monthHidden, setMonthHidden] = useState(() => id ? getFlag('hidden', id, year, month) : false);
  const [monthSettled, setMonthSettled] = useState(() => id ? getFlag('settled', id, year, month) : false);
  useEffect(() => {
    if (!id) return;
    setMonthHidden(getFlag('hidden', id, year, month));
    setMonthSettled(getFlag('settled', id, year, month));
  }, [id, year, month]);
  const toggleMonthHidden = (v: boolean) => {
    if (!id) return;
    const prev = monthHidden;
    setFlag('hidden', id, year, month, v);
    setMonthHidden(v);
    recordAction(
      `${v ? 'Hid' : 'Unhid'} ledger ${ledgerName} (${label})`,
      { kind: 'ledger_flag', ledgerId: id, year, month, flag: 'hidden', value: v },
      { kind: 'ledger_flag', ledgerId: id, year, month, flag: 'hidden', value: prev },
    );
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals_dash'] });
  };
  const toggleMonthSettled = (v: boolean) => {
    if (!id) return;
    const prev = monthSettled;
    setFlag('settled', id, year, month, v);
    setMonthSettled(v);
    recordAction(
      `${v ? 'Settled' : 'Unsettled'} ledger ${ledgerName} (${label})`,
      { kind: 'ledger_flag', ledgerId: id, year, month, flag: 'settled', value: v },
      { kind: 'ledger_flag', ledgerId: id, year, month, flag: 'settled', value: prev },
    );
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals_dash'] });
  };

  const startStr = fmt(winStart);
  const endStr = fmt(winEnd);

  const entriesQ = useQuery({
    queryKey: ['custom_ledger_entries', user?.id, id, treatAsRecurring ? 'all' : startStr, treatAsRecurring ? 'all' : endStr],
    queryFn: async () => {
      let q = supabase.from('ledger_entries' as any).select('*').eq('custom_ledger_id', id!).order('date', { ascending: false });
      if (!treatAsRecurring) q = q.gte('date', startStr).lt('date', endStr);
      const { data, error } = await q;
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user && !!id,
  });

  const invalidateLedger = () => {
    qc.invalidateQueries({ queryKey: ['custom_ledger_one'] });
    qc.invalidateQueries({ queryKey: ['custom_ledgers'] });
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals_dash'] });
    qc.invalidateQueries({ queryKey: ['emi_total'] });
  };

  const updateLedger = useMutation({
    mutationFn: async (patch: any) => {
      const prev = ledgerQ.data;
      const { error } = await supabase.from('custom_ledgers' as any).update(patch).eq('id', id!);
      if (error) throw error;
      if (prev) {
        const prevPatch = Object.fromEntries(Object.keys(patch).map(k => [k, prev[k]]));
        recordAction(
          `Updated ledger · ${prev.name}`,
          { kind: 'update', table: 'custom_ledgers', id: id!, set: patch, prev: prevPatch },
          { kind: 'update', table: 'custom_ledgers', id: id!, set: prevPatch, prev: patch },
        );
      }
    },
    onSuccess: invalidateLedger,
  });
  const renameLedger = useMutation({
    mutationFn: async (name: string) => {
      const prev = ledgerQ.data;
      const { error } = await supabase.from('custom_ledgers' as any).update({ name } as any).eq('id', id!);
      if (error) throw error;
      if (prev) recordAction(
        `Renamed ledger · ${prev.name} → ${name}`,
        { kind: 'update', table: 'custom_ledgers', id: id!, set: { name }, prev },
        { kind: 'update', table: 'custom_ledgers', id: id!, set: { name: prev.name }, prev: { name } },
      );
    },
    onSuccess: () => { invalidateLedger(); toast.success('Ledger renamed'); },
  });
  const deleteLedger = useMutation({
    mutationFn: async () => {
      const ledgerRow = ledgerQ.data;
      const { data: allEntries } = await supabase.from('ledger_entries' as any).select('*').eq('custom_ledger_id', id!);
      await supabase.from('ledger_entries' as any).delete().eq('custom_ledger_id', id!);
      const { error } = await supabase.from('custom_ledgers' as any).delete().eq('id', id!);
      if (error) throw error;
      if (ledgerRow) {
        const entryList = (allEntries as any[]) || [];
        const forwardOps: Op[] = [
          ...entryList.map(row => ({ kind: 'delete' as const, table: 'ledger_entries', row })),
          { kind: 'delete', table: 'custom_ledgers', row: ledgerRow },
        ];
        const inverseOps: Op[] = [
          { kind: 'insert', table: 'custom_ledgers', row: ledgerRow },
          ...entryList.map(row => ({ kind: 'insert' as const, table: 'ledger_entries', row })),
        ];
        recordAction(`Deleted ledger · ${ledgerRow.name}`, forwardOps, inverseOps);
      }
    },
    onSuccess: () => { invalidateLedger(); toast.success('Ledger deleted'); navigate(side === 'in' ? '/incoming' : '/outgoing'); },
  });

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  useEffect(() => { setNameDraft(ledgerName); }, [ledgerName]);

  const isIn = side === 'in';
  const grad = isIn ? 'from-[#065F46] to-[#10B981]' : 'from-[#065F46] to-[#34D399]';
  const back = isIn ? '/incoming' : '/outgoing';
  const total = monthSettled ? 0 : (entriesQ.data || []).reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => navigate(back)} className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground active:scale-95 px-2 py-1 rounded-lg">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <button onClick={() => !isProtected && setRenaming(true)} className="text-right min-w-0 group">
          <h1 className={`text-xl font-bold bg-gradient-to-r ${grad} bg-clip-text text-transparent truncate group-hover:opacity-80`}>{ledgerName}</h1>
          <p className="text-[11px] text-muted-foreground">
            {treatAsRecurring ? (recurring ? 'Recurring · all months' : 'Synced · all months') : label}
            {!isProtected && ' · tap to edit'}
          </p>
        </button>
      </div>

      {renaming && (
        <Card className="border-0 shadow-md rounded-2xl animate-fade-in">
          <CardContent className="p-3 space-y-2">
            <Input value={nameDraft} onChange={e => setNameDraft(e.target.value)} placeholder="Ledger name" className="h-10 rounded-lg" />
            <div className="flex gap-2">
              <Button onClick={() => { if (nameDraft.trim() && nameDraft.trim() !== ledgerName) renameLedger.mutate(nameDraft.trim()); setRenaming(false); }} className="flex-1 rounded-lg gap-2"><Save className="w-4 h-4" /> Save</Button>
              <Button variant="outline" onClick={() => { setRenaming(false); setNameDraft(ledgerName); }} className="rounded-lg"><X className="w-4 h-4" /></Button>
              <Button variant="destructive" onClick={() => setConfirmDeleteLedger(true)} className="rounded-lg gap-1"><Trash2 className="w-4 h-4" /> Delete</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Per-month + Sync toggles */}
      <Card className="border-0 shadow-sm rounded-2xl">
        <CardContent className="p-3 space-y-2">
          <div className="flex items-center justify-between gap-3 px-1 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <Repeat className="w-4 h-4 text-[#10B981] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Synced across months</p>
                <p className="text-[10px] text-muted-foreground">Carry entries to every month{recurring ? ' (always on for EMIs)' : ''}.</p>
              </div>
            </div>
            <Switch
              checked={isSynced || recurring}
              disabled={recurring || updateLedger.isPending}
              onCheckedChange={(v) => updateLedger.mutate({ synced: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-3 px-1 py-1.5 border-t border-border/50">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Settled (this month)</p>
                <p className="text-[10px] text-muted-foreground">Marks all entries as settled for {label} only.</p>
              </div>
            </div>
            <Switch checked={monthSettled} onCheckedChange={toggleMonthSettled} />
          </div>
          <div className="flex items-center justify-between gap-3 px-1 py-1.5 border-t border-border/50">
            <div className="flex items-center gap-2 min-w-0">
              <EyeOff className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Hide from calculations (this month)</p>
                <p className="text-[10px] text-muted-foreground">Excludes this ledger from totals for {label} only.</p>
              </div>
            </div>
            <Switch checked={monthHidden} onCheckedChange={toggleMonthHidden} />
          </div>
        </CardContent>
      </Card>

      <Card className="border-0 shadow-md rounded-2xl">
        <CardContent className="p-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => navigate(`${back}/ledger/${id}/entry/new`)} className="rounded-xl gap-2 active:scale-95">
              <Plus className="w-4 h-4" /> Add Entry
            </Button>
            <Button variant="outline" onClick={() => exportLedgerPdf({
              title: ledgerName,
              side,
              rangeLabel: treatAsRecurring ? (recurring ? 'Recurring · all months' : 'Synced · all months') : label,
              entries: entriesQ.data || [],
              total,
              currencySymbol: '',
              formatAmount,
            })} className="rounded-xl gap-2 active:scale-95">
              <FileDown className="w-4 h-4" /> Export PDF
            </Button>
          </div>

          <div className="rounded-2xl bg-background overflow-hidden border border-border/40">
            {(entriesQ.data || []).length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-6">No entries{treatAsRecurring ? '' : ' this month'} yet.</p>
            )}
            <div className="divide-y divide-border/50">
              {(entriesQ.data || []).map(e => (
                <button
                  key={e.id}
                  onClick={() => navigate(`${back}/ledger/${id}/entry/${e.id}`)}
                  className={`w-full flex items-center gap-2 px-3 py-3 hover:bg-muted/30 active:scale-[0.99] text-left ${(e.is_settled || monthSettled) ? 'opacity-70 line-through' : ''}`}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{e.person_name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{e.date}{e.notes ? ` · ${e.notes}` : ''}</p>
                  </div>
                  <div className={`text-sm font-bold shrink-0 ${isIn ? 'text-emerald-600' : 'text-rose-600'}`}>{formatAmount(Number(e.amount))}</div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between px-3 py-3 bg-muted/30 border-t border-border/60 text-sm font-bold">
              <span className="text-foreground">Total{treatAsRecurring ? ' (per month)' : ''}{monthHidden ? ' · hidden this month' : ''}{monthSettled ? ' · settled' : ''}</span>
              <span className={isIn ? 'text-emerald-600' : 'text-rose-600'}>{formatAmount(total)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDeleteLedger}
        onOpenChange={setConfirmDeleteLedger}
        title={`Delete "${ledgerName}" ledger?`}
        description="This deletes the custom ledger and all its entries across months."
        confirmLabel="Delete Ledger"
        onConfirm={() => {
          setConfirmDeleteLedger(false);
          deleteLedger.mutate();
        }}
      />
    </div>
  );
}

async function exportLedgerPdf(opts: {
  title: string;
  side: Side;
  rangeLabel: string;
  entries: any[];
  total: number;
  currencySymbol: string;
  formatAmount: (n: number) => string;
}) {
  const { title, side, rangeLabel, entries, total, formatAmount } = opts;
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  // Gradient header (simulated with horizontal slices)
  const startColor = side === 'in' ? [6, 95, 70] : [6, 95, 70];
  const endColor   = side === 'in' ? [16, 185, 129] : [52, 211, 153];
  const headerH = 90;
  const slices = 60;
  for (let i = 0; i < slices; i++) {
    const t = i / (slices - 1);
    const r = Math.round(startColor[0] + (endColor[0] - startColor[0]) * t);
    const g = Math.round(startColor[1] + (endColor[1] - startColor[1]) * t);
    const b = Math.round(startColor[2] + (endColor[2] - startColor[2]) * t);
    doc.setFillColor(r, g, b);
    doc.rect((pageW / slices) * i, 0, pageW / slices + 1, headerH, 'F');
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(pdfSafeText(title), 32, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(pdfSafeText(`${side === 'in' ? 'Incoming Ledger' : 'Outgoing Ledger'}  ·  ${rangeLabel}`), 32, 60);
  doc.setFontSize(9);
  doc.text(pdfSafeText(`Generated ${new Date().toLocaleString()}`), 32, 76);

  const rows = entries.map((e) => [
    pdfSafeText(e.person_name || '-'),
    pdfSafeText(e.date || '-'),
    pdfSafeText(e.notes || '-'),
    e.is_settled ? 'Settled' : 'Pending',
    pdfSafeText(formatAmount(Number(e.amount || 0))),
  ]);

  autoTable(doc, {
    startY: headerH + 18,
    head: [['Name', 'Date', 'Notes', 'Status', 'Amount']],
    body: rows,
    foot: [['', '', '', 'Total', pdfSafeText(formatAmount(total))]],
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 8, textColor: [30, 41, 59] },
    headStyles: { fillColor: startColor as any, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: side === 'in' ? [236, 253, 245] : [255, 241, 242] },
    footStyles: { fillColor: endColor as any, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 4: { halign: 'right' }, 3: { halign: 'center' } },
    margin: { left: 24, right: 24 },
  });

  doc.save(`${title.replace(/[^a-z0-9]+/gi, '_')}_ledger.pdf`);
}
