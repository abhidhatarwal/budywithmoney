import { useEffect, useMemo, useState } from 'react';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  EyeOff,
  FileDown,
  HandCoins,
  Landmark,
  Lock,
  Pencil,
  Plus,
  Repeat,
  Save,
  Ticket,
  Trash2,
} from 'lucide-react';
import { isEmiLedger, PROTECTED_IN, PROTECTED_OUT } from '@/hooks/useCustomLedgers';
import { getFlag, setFlag } from '@/lib/ledgerMonthFlags';
import { recordAction } from '@/lib/actionHistory';
import { pdfSafeText } from '@/lib/portfolioReport';
import ConfirmDialog from '@/components/ConfirmDialog';
import { toast } from 'sonner';

const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const MIX_COLORS = ['#065F46', '#047857', '#059669', '#10B981', '#34D399', '#6EE7B7'];

type Side = 'in' | 'out';

interface CustomLedgerRow {
  id: string;
  name: string;
  side: Side;
  synced?: boolean;
}

interface LedgerEntryRow {
  id: string;
  custom_ledger_id: string;
  person_name: string;
  amount: number | string;
  date: string;
  notes?: string | null;
  is_settled?: boolean | null;
}

type QueryPromise<T> = Promise<{ data: T | null; error: unknown }>;

interface CustomLedgersTable {
  select: (cols: string) => { eq: (col: string, val: string) => { maybeSingle: () => QueryPromise<CustomLedgerRow> } };
  update: (patch: Record<string, unknown>) => { eq: (col: string, val: string) => QueryPromise<unknown> };
}

interface LedgerEntriesTable {
  select: (cols: string) => {
    eq: (col: string, val: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        then: QueryPromise<LedgerEntryRow[]>['then'];
        gte: (col: string, val: string) => { lt: (col: string, val: string) => QueryPromise<LedgerEntryRow[]> };
      };
    };
  };
}

function getFromTable<T>(table: string): T {
  return (supabase as unknown as { from: (name: string) => T }).from(table);
}

function getLedgerIcon(name: string) {
  const n = name.trim().toLowerCase();
  if (n.includes('bank')) return Landmark;
  if (n.includes('voucher')) return Ticket;
  if (n.includes('lended') || n.includes('borrowed') || n.includes('loan')) return HandCoins;
  if (n.includes('credit') || n.includes('card')) return CreditCard;
  if (n === 'emis' || n.includes('emi')) return CalendarClock;
  return BookOpen;
}

function getInitials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function LedgerPage({ side }: { side: Side }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { formatAmount } = useCurrency();
  const { month, year, label, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const qc = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDeleteLedger, setConfirmDeleteLedger] = useState(false);
  const [entryFilter, setEntryFilter] = useState<'all' | 'pending' | 'settled'>('all');

  const winStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const winEnd = useCycle && salaryDate
    ? cycleEnd
    : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);

  const ledgerQ = useQuery({
    queryKey: ['custom_ledger_one', id],
    queryFn: async () => {
      const { data, error } = await getFromTable<CustomLedgersTable>('custom_ledgers')
        .select('*')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const ledgerName = ledgerQ.data?.name || 'Ledger';
  const isSynced = !!ledgerQ.data?.synced;
  const recurring = isEmiLedger(ledgerName);
  const protectedNames = side === 'in' ? PROTECTED_IN : PROTECTED_OUT;
  const isProtected = protectedNames.some((p) => p.toLowerCase() === ledgerName.toLowerCase());
  const treatAsRecurring = recurring || isSynced;

  const [monthHidden, setMonthHidden] = useState(() => (id ? getFlag('hidden', id, year, month) : false));
  const [monthSettled, setMonthSettled] = useState(() => (id ? getFlag('settled', id, year, month) : false));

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
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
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
    qc.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
  };

  const startStr = fmt(winStart);
  const endStr = fmt(winEnd);

  const entriesQ = useQuery({
    queryKey: [
      'custom_ledger_entries',
      user?.id,
      id,
      treatAsRecurring ? 'all' : startStr,
      treatAsRecurring ? 'all' : endStr,
    ],
    queryFn: async () => {
      const ordered = getFromTable<LedgerEntriesTable>('ledger_entries')
        .select('*')
        .eq('custom_ledger_id', id!)
        .order('date', { ascending: false });
      const { data, error } = treatAsRecurring
        ? await ordered
        : await ordered.gte('date', startStr).lt('date', endStr);
      if (error) throw error;
      return data || [];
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
    mutationFn: async (patch: Record<string, unknown>) => {
      const prev = ledgerQ.data;
      const { error } = await getFromTable<CustomLedgersTable>('custom_ledgers')
        .update(patch)
        .eq('id', id!);
      if (error) throw error;
      if (prev) {
        const prevRecord = prev as unknown as Record<string, unknown>;
        const prevPatch = Object.fromEntries(Object.keys(patch).map((k) => [k, prevRecord[k]]));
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
      const { error } = await getFromTable<CustomLedgersTable>('custom_ledgers')
        .update({ name })
        .eq('id', id!);
      if (error) throw error;
      if (prev) {
        recordAction(
          `Renamed ledger · ${prev.name} → ${name}`,
          { kind: 'update', table: 'custom_ledgers', id: id!, set: { name }, prev: { name: prev.name } },
          { kind: 'update', table: 'custom_ledgers', id: id!, set: { name: prev.name }, prev: { name } },
        );
      }
    },
    onSuccess: () => {
      invalidateLedger();
      toast.success('Ledger updated');
    },
  });

  const deleteLedger = useMutation({
    mutationFn: async () => {
      if (!id) return;
      const prev = getFlag('removed', id, year, month);
      setFlag('removed', id, year, month, true);
      recordAction(
        `Deleted ledger ${ledgerName} (${label})`,
        { kind: 'ledger_flag', ledgerId: id, year, month, flag: 'removed', value: true },
        { kind: 'ledger_flag', ledgerId: id, year, month, flag: 'removed', value: prev },
      );
    },
    onSuccess: () => {
      invalidateLedger();
      toast.success(`Deleted from ${label}`);
      navigate(side === 'in' ? '/incoming' : '/outgoing');
    },
  });

  const [nameDraft, setNameDraft] = useState('');
  useEffect(() => {
    setNameDraft(ledgerName);
  }, [ledgerName, editOpen]);

  const isIn = side === 'in';
  const back = isIn ? '/incoming' : '/outgoing';
  const entries = useMemo(() => entriesQ.data || [], [entriesQ.data]);

  const pendingEntries = useMemo(() => entries.filter((e) => !e.is_settled), [entries]);
  const settledEntries = useMemo(() => entries.filter((e) => !!e.is_settled), [entries]);
  const rawTotal = useMemo(
    () => pendingEntries.reduce((s, e) => s + Number(e.amount || 0), 0),
    [pendingEntries],
  );
  const total = monthSettled ? 0 : rawTotal;
  const maxEntryAmt = Math.max(1, ...entries.map((e) => Math.max(0, Number(e.amount || 0))));

  const mixSegments = useMemo(() => {
    if (total <= 0) return [];
    const sorted = [...pendingEntries]
      .filter((e) => Number(e.amount) > 0)
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .map((e) => ({ id: e.id, name: e.person_name, value: Number(e.amount) }));
    if (sorted.length <= 5) return sorted;
    const top = sorted.slice(0, 4);
    const rest = sorted.slice(4).reduce((s, x) => s + x.value, 0);
    return [...top, { id: 'others', name: 'Others', value: rest }];
  }, [pendingEntries, total]);

  const filteredEntries = useMemo(() => {
    if (entryFilter === 'pending') return pendingEntries;
    if (entryFilter === 'settled') return settledEntries;
    return entries;
  }, [entries, pendingEntries, settledEntries, entryFilter]);

  const LedgerIcon = getLedgerIcon(ledgerName);
  const subtitle = treatAsRecurring ? (recurring ? 'Recurring · all months' : 'Synced · all months') : label;

  const saveEditName = () => {
    const trimmed = nameDraft.trim();
    if (!isProtected && trimmed && trimmed !== ledgerName) {
      renameLedger.mutate(trimmed);
    }
    setEditOpen(false);
  };

  return (
    <div className="space-y-4 animate-float-up">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(back)}
          className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border/60 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted/60 active:scale-95 transition shadow-sm"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="inline-flex items-center gap-1.5 min-w-0 max-w-[65%] rounded-full px-2.5 py-1 hover:bg-[#10B981]/10 active:scale-95 transition group"
        >
          <span className="text-xs font-bold text-[#065F46] dark:text-[#34D399] truncate">
            {ledgerName}
          </span>
          <Pencil className="w-3 h-3 text-muted-foreground group-hover:text-foreground shrink-0" />
        </button>
      </div>

      {/* Hero Card */}
      <Card
        className={`rounded-3xl border border-[#10B981]/25 shadow-md overflow-hidden bg-gradient-to-br from-[#065F46]/14 via-card to-[#34D399]/16 dark:from-[#065F46]/35 dark:via-card dark:to-[#10B981]/15 ${
          monthSettled || monthHidden ? 'opacity-80' : ''
        }`}
      >
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="flex items-center gap-3 min-w-0 text-left group active:scale-[0.98] transition"
            >
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow-sm shrink-0 text-white">
                <LedgerIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="text-base font-bold text-foreground truncate group-hover:text-[#065F46] dark:group-hover:text-[#34D399] transition">
                    {ledgerName}
                  </h1>
                  <Pencil className="w-3 h-3 text-muted-foreground/80 shrink-0" />
                </div>
                <p className="text-[11px] font-medium text-muted-foreground truncate">{subtitle}</p>
              </div>
            </button>

            <div className="flex flex-wrap justify-end gap-1 shrink-0">
              {monthSettled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-bold text-[#065F46] dark:text-[#34D399]">
                  <CheckCircle2 className="w-3 h-3" /> Settled
                </span>
              )}
              {monthHidden && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  <EyeOff className="w-3 h-3" /> Hidden
                </span>
              )}
              {(isSynced || recurring) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/12 px-2 py-0.5 text-[10px] font-semibold text-[#065F46] dark:text-[#34D399]">
                  <Repeat className="w-3 h-3" /> {recurring ? 'Recurring' : 'Synced'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <p className="text-[30px] sm:text-3xl font-extrabold tracking-tight tabular-nums bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">
              {formatAmount(total)}
            </p>
            <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
              {pendingEntries.length} pending{settledEntries.length > 0 ? ` · ${settledEntries.length} settled` : ''}
            </span>
          </div>

          {mixSegments.length > 0 && (
            <div className="space-y-2">
              <div className="h-2 w-full rounded-full bg-background/60 dark:bg-black/25 p-0.5 flex gap-0.5 overflow-hidden ring-1 ring-border/30">
                {mixSegments.map((seg, idx) => (
                  <div
                    key={seg.id}
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(3, (seg.value / total) * 100)}%`,
                      backgroundColor: MIX_COLORS[idx % MIX_COLORS.length],
                    }}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {mixSegments.slice(0, 4).map((seg, idx) => (
                  <span key={seg.id} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: MIX_COLORS[idx % MIX_COLORS.length] }}
                    />
                    <span className="truncate max-w-[90px] font-medium text-foreground/85">{seg.name}</span>
                    <span className="tabular-nums text-[10px]">
                      {((seg.value / total) * 100).toFixed(0)}%
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Action Row */}
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          onClick={() => navigate(`${back}/ledger/${id}/entry/new`)}
          className="h-10 rounded-2xl border-0 shadow-sm text-xs font-semibold text-white bg-gradient-to-r from-[#065F46] via-[#059669] to-[#10B981] gap-1.5 active:scale-[0.98] transition"
        >
          <Plus className="w-4 h-4" /> Add Entry
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() =>
            exportLedgerPdf({
              title: ledgerName,
              side,
              rangeLabel: treatAsRecurring ? (recurring ? 'Recurring · all months' : 'Synced · all months') : label,
              entries,
              total,
              currencySymbol: '',
              formatAmount,
            })
          }
          className="h-10 rounded-2xl border-border/60 bg-card/80 backdrop-blur-sm shadow-sm text-xs font-semibold gap-1.5 hover:bg-muted/60 active:scale-[0.98] transition"
        >
          <FileDown className="w-4 h-4 text-[#10B981]" /> Export PDF
        </Button>
      </div>

      {/* Entries List */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Entries</h2>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-foreground/80 tabular-nums">
              {entries.length}
            </span>
          </div>

          {pendingEntries.length > 0 && settledEntries.length > 0 && (
            <div className="inline-flex items-center rounded-full bg-muted/70 p-0.5">
              {(['all', 'pending', 'settled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setEntryFilter(tab)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium capitalize transition ${
                    entryFilter === tab
                      ? 'bg-card text-foreground shadow-sm font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredEntries.length === 0 ? (
          <button
            type="button"
            onClick={() => navigate(`${back}/ledger/${id}/entry/new`)}
            className="w-full rounded-3xl border border-dashed border-border/70 bg-card/50 py-8 px-4 text-center hover:border-[#10B981]/50 hover:bg-[#10B981]/5 active:scale-[0.99] transition"
          >
            <p className="text-xs font-medium text-muted-foreground">No entries yet.</p>
          </button>
        ) : (
          <Card className="rounded-3xl border border-border/50 dark:border-white/[0.07] shadow-sm bg-card overflow-hidden">
            <CardContent className="p-0 divide-y divide-border/50">
              {filteredEntries.map((e) => {
                const amt = Number(e.amount || 0);
                const settled = !!e.is_settled || monthSettled;
                const share = !settled && total > 0 && amt > 0 ? (amt / total) * 100 : 0;
                const barWidth = amt > 0 ? Math.max(4, (amt / maxEntryAmt) * 100) : 0;

                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => navigate(`${back}/ledger/${id}/entry/${e.id}`)}
                    className={`w-full px-3.5 py-3 flex items-center gap-3 hover:bg-muted/40 active:scale-[0.995] transition text-left ${
                      settled ? 'opacity-65' : ''
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                        settled
                          ? 'bg-muted text-muted-foreground'
                          : 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                      }`}
                    >
                      {settled ? <CheckCircle2 className="w-4 h-4" /> : getInitials(e.person_name)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className={`text-sm font-semibold text-foreground truncate ${settled ? 'line-through' : ''}`}>
                          {e.person_name}
                        </p>
                        {share > 0 && (
                          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground tabular-nums">
                            {share.toFixed(0)}%
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {e.date}
                        {e.notes ? ` · ${e.notes}` : ''}
                      </p>
                      {!settled && amt > 0 && (
                        <div className="h-1 w-full max-w-[140px] rounded-full bg-muted/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <span
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        settled ? 'text-muted-foreground line-through' : 'text-[#065F46] dark:text-[#34D399]'
                      }`}
                    >
                      {formatAmount(amt)}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        )}
      </section>

      {/* Edit Ledger Dialog (opened by tapping ledger name) */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-sm w-[95vw] rounded-3xl bg-gradient-to-br from-card via-card to-[#10B981]/10 border-0 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">
              Edit Ledger
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Ledger Name
              </label>
              {isProtected ? (
                <div className="h-11 rounded-xl bg-muted/50 px-3 flex items-center justify-between text-sm font-semibold text-foreground">
                  <span className="truncate">{ledgerName}</span>
                  <Lock className="w-4 h-4 text-muted-foreground shrink-0" />
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Ledger name"
                    className="h-11 rounded-xl flex-1"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveEditName();
                    }}
                  />
                  <Button
                    type="button"
                    onClick={saveEditName}
                    disabled={!nameDraft.trim() || renameLedger.isPending}
                    className="h-11 rounded-xl px-4 gap-1.5 bg-gradient-to-r from-[#065F46] to-[#10B981] text-white border-0"
                  >
                    <Save className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Settings toggles */}
            <div className="rounded-2xl bg-background/70 border border-border/50 divide-y divide-border/50 px-3">
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Repeat className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span className="text-sm font-medium truncate">Synced across months</span>
                </div>
                <Switch
                  checked={isSynced || recurring}
                  disabled={recurring || updateLedger.isPending}
                  onCheckedChange={(v) => updateLedger.mutate({ synced: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-sm font-medium truncate">Settled</span>
                </div>
                <Switch checked={monthSettled} onCheckedChange={toggleMonthSettled} />
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <EyeOff className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-sm font-medium truncate">Hide from calculations</span>
                </div>
                <Switch checked={monthHidden} onCheckedChange={toggleMonthHidden} />
              </div>
            </div>

            {/* Delete from active period */}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditOpen(false);
                setConfirmDeleteLedger(true);
              }}
              className="w-full h-11 rounded-2xl gap-2 text-muted-foreground hover:text-foreground border-border/60"
            >
              <Trash2 className="w-4 h-4" />
              Delete from {label}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteLedger}
        onOpenChange={setConfirmDeleteLedger}
        title={`Delete "${ledgerName}" from ${label}?`}
        description={`This deletes this ledger from ${label} only. Other months keep their data.`}
        confirmLabel="Delete"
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
  entries: LedgerEntryRow[];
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

  const startColor: [number, number, number] = [6, 95, 70];
  const endColor: [number, number, number] = [16, 185, 129];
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
    headStyles: { fillColor: startColor, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    footStyles: { fillColor: endColor, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 4: { halign: 'right' }, 3: { halign: 'center' } },
    margin: { left: 24, right: 24 },
  });

  doc.save(`${title.replace(/[^a-z0-9]+/gi, '_')}_ledger.pdf`);
}
