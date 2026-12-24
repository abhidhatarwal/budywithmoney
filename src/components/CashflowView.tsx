import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  EyeOff,
  HandCoins,
  Landmark,
  Lock,
  Plus,
  Repeat,
  Ticket,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MonthYearSelector from '@/components/MonthYearSelector';
import EntryDetailDialog, { type EntryDetailValue } from '@/components/EntryDetailDialog';
import { getFlag, LEDGER_FLAGS_CHANGED } from '@/lib/ledgerMonthFlags';
import type { CustomLedger } from '@/hooks/useCustomLedgers';
import { isEmiLedger } from '@/hooks/useCustomLedgers';

export interface CashflowItem {
  id: string;
  name: string;
  amount: number;
}

interface CashflowViewProps {
  side: 'in' | 'out';
  title: string;
  itemNoun: string;
  items: CashflowItem[];
  isLoading: boolean;
  protectedNames: string[];
  ledgers: CustomLedger[];
  onSaveItem: (next: EntryDetailValue) => void;
  onDeleteItem: (id: string) => void;
  onCreateLedger: (name: string, onSuccess: () => void) => void;
  createLedgerPending?: boolean;
  includeEmi?: boolean;
  onToggleIncludeEmi?: (next: boolean) => void;
}

const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const IN_SEGMENT_COLORS = ['#065F46', '#047857', '#059669', '#10B981', '#34D399', '#6EE7B7'];
const OUT_SEGMENT_COLORS = ['#BE123C', '#E11D48', '#F43F5E', '#FB7185', '#065F46', '#94A3B8'];

function getInitials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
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

interface LedgerEntryAmountRow {
  custom_ledger_id: string | null;
  amount: number | string;
  is_settled: boolean | null;
}

type LedgerEntryQueryResult = Promise<{ data: LedgerEntryAmountRow[] | null; error: unknown }>;

interface LedgerEntryQueryBuilder {
  select: (columns: string) => {
    gte: (col: string, val: string) => {
      lt: (col: string, val: string) => {
        not: (col: string, op: string, val: null) => LedgerEntryQueryResult;
      };
    };
    in: (col: string, vals: string[]) => LedgerEntryQueryResult;
  };
}

function fromLedgerEntries(): LedgerEntryQueryBuilder {
  return (supabase as unknown as { from: (table: string) => LedgerEntryQueryBuilder }).from('ledger_entries');
}

function useLedgerStats(
  side: 'in' | 'out',
  ledgers: CustomLedger[],
  winStart: Date,
  winEnd: Date,
) {
  const { user } = useAuth();
  const syncedIds = useMemo(
    () =>
      ledgers
        .filter((l) => l.synced || (side === 'out' && isEmiLedger(l.name)))
        .map((l) => l.id)
        .sort(),
    [ledgers, side],
  );
  const startStr = fmtDate(winStart);
  const endStr = fmtDate(winEnd);

  return useQuery({
    queryKey: ['custom_ledger_totals', 'cashflow', side, user?.id, startStr, endStr, syncedIds.join(',')],
    queryFn: async () => {
      const sums: Record<string, number> = {};
      const counts: Record<string, number> = {};
      const syncedSet = new Set(syncedIds);
      const table = fromLedgerEntries();

      const { data: windowed, error } = await table
        .select('custom_ledger_id, amount, is_settled')
        .gte('date', startStr)
        .lt('date', endStr)
        .not('custom_ledger_id', 'is', null);
      if (error) throw error;

      const ledgerIdSet = new Set(ledgers.map((l) => l.id));
      for (const r of windowed || []) {
        const lid = r.custom_ledger_id;
        if (!lid || !ledgerIdSet.has(lid) || syncedSet.has(lid) || r.is_settled) continue;
        sums[lid] = (sums[lid] || 0) + Number(r.amount);
        counts[lid] = (counts[lid] || 0) + 1;
      }

      if (syncedIds.length > 0) {
        const { data: syncedRows, error: sErr } = await table
          .select('custom_ledger_id, amount, is_settled')
          .in('custom_ledger_id', syncedIds);
        if (sErr) throw sErr;

        for (const r of syncedRows || []) {
          const lid = r.custom_ledger_id;
          if (!lid || r.is_settled) continue;
          sums[lid] = (sums[lid] || 0) + Number(r.amount);
          counts[lid] = (counts[lid] || 0) + 1;
        }
      }

      return { sums, counts };
    },
    enabled: !!user,
  });
}

export default function CashflowView({
  side,
  title,
  itemNoun,
  items,
  isLoading,
  protectedNames,
  ledgers,
  onSaveItem,
  onDeleteItem,
  onCreateLedger,
  createLedgerPending,
  includeEmi = false,
  onToggleIncludeEmi,
}: CashflowViewProps) {
  const navigate = useNavigate();
  const { month, year, setMonth, setYear, label, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const { formatAmount } = useCurrency();

  const winStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
  const winEnd = useCycle && salaryDate
    ? cycleEnd
    : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);

  const ledgerStats = useLedgerStats(side, ledgers, winStart, winEnd);

  const [, setFlagRevision] = useState(0);
  useEffect(() => {
    const onFlag = () => setFlagRevision((v) => v + 1);
    window.addEventListener(LEDGER_FLAGS_CHANGED, onFlag);
    return () => window.removeEventListener(LEDGER_FLAGS_CHANGED, onFlag);
  }, []);

  const [detail, setDetail] = useState<EntryDetailValue | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newLedgerName, setNewLedgerName] = useState('');

  const isIn = side === 'in';
  const basePath = isIn ? '/incoming' : '/outgoing';
  const emiLedger = isIn ? undefined : ledgers.find((l) => isEmiLedger(l.name));
  const regularLedgers = useMemo(
    () => (isIn ? ledgers : ledgers.filter((l) => !isEmiLedger(l.name))),
    [isIn, ledgers],
  );

  const sums = ledgerStats.data?.sums || {};
  const counts = ledgerStats.data?.counts || {};

  const getLedgerEffectiveAmount = (ledger: CustomLedger) => {
    const settled = getFlag('settled', ledger.id, year, month);
    const hidden = getFlag('hidden', ledger.id, year, month);
    const removed = getFlag('removed', ledger.id, year, month);
    if (settled || hidden || removed) return 0;
    return sums[ledger.id] || 0;
  };

  const directTotal = useMemo(
    () => items.reduce((s, r) => s + Number(r.amount || 0), 0),
    [items],
  );

  const regularLedgersTotal = useMemo(
    () => regularLedgers.reduce((s, l) => s + getLedgerEffectiveAmount(l), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [regularLedgers, sums, year, month],
  );

  const emiRawAmount = emiLedger ? (sums[emiLedger.id] || 0) : 0;
  const emiEffectiveAmount = emiLedger ? getLedgerEffectiveAmount(emiLedger) : 0;
  const emiEntryCount = emiLedger ? (counts[emiLedger.id] || 0) : 0;

  const ledgersTotal = regularLedgersTotal + (includeEmi ? emiEffectiveAmount : 0);
  const grandTotal = directTotal + ledgersTotal;
  const maxDirectAmount = Math.max(1, ...items.map((r) => Math.max(0, Number(r.amount || 0))));

  const compositionSegments = useMemo(() => {
    const entries: { key: string; name: string; value: number }[] = [
      ...items
        .filter((i) => i.amount > 0)
        .map((i) => ({ key: `item-${i.id}`, name: i.name, value: i.amount })),
      ...regularLedgers
        .map((l) => ({ key: `ledger-${l.id}`, name: l.name, value: getLedgerEffectiveAmount(l) }))
        .filter((x) => x.value > 0),
      ...(includeEmi && emiLedger && emiEffectiveAmount > 0
        ? [{ key: `ledger-${emiLedger.id}`, name: 'EMIs', value: emiEffectiveAmount }]
        : []),
    ].sort((a, b) => b.value - a.value);

    if (entries.length <= 5) return entries;
    const top = entries.slice(0, 4);
    const rest = entries.slice(4).reduce((s, e) => s + e.value, 0);
    return [...top, { key: 'other', name: 'Others', value: rest }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, regularLedgers, includeEmi, emiLedger, emiEffectiveAmount, sums, year, month]);

  const segmentColors = isIn ? IN_SEGMENT_COLORS : OUT_SEGMENT_COLORS;
  const topContributor = compositionSegments[0];

  const openRow = (row: CashflowItem) => {
    setActiveId(row.id);
    setDetail({ id: row.id, name: row.name, amount: Number(row.amount) });
    setDetailOpen(true);
  };

  const openAdd = () => {
    setActiveId(null);
    setDetail({ name: '', amount: 0 });
    setDetailOpen(true);
  };

  const handleCreateLedger = () => {
    const trimmed = newLedgerName.trim();
    if (!trimmed) return;
    onCreateLedger(trimmed, () => {
      setNewLedgerName('');
      setCreateOpen(false);
    });
  };

  const HeroIcon = isIn ? ArrowDownLeft : ArrowUpRight;

  if (isLoading) {
    return (
      <div className="flex justify-center p-10">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-float-up">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1
            className={`text-2xl font-bold tracking-tight bg-clip-text text-transparent ${
              isIn
                ? 'bg-gradient-to-r from-[#065F46] via-[#10B981] to-[#34D399] dark:from-[#34D399] dark:to-[#10B981]'
                : 'bg-gradient-to-r from-rose-600 via-rose-500 to-[#065F46] dark:from-rose-400 dark:to-[#34D399]'
            }`}
          >
            {title}
          </h1>
          <p className="text-[11px] font-medium text-muted-foreground mt-0.5 truncate">{label}</p>
        </div>

        <MonthYearSelector
          month={month}
          year={year}
          onMonthChange={setMonth}
          onYearChange={setYear}
        />
      </div>

      {/* Signature Cashflow Stream Hero Card */}
      <Card
        className={`rounded-3xl border shadow-md overflow-hidden ${
          isIn
            ? 'border-[#10B981]/20 bg-gradient-to-br from-[#065F46]/12 via-card to-[#34D399]/15 dark:from-[#065F46]/35 dark:via-card dark:to-[#10B981]/15'
            : 'border-rose-500/20 bg-gradient-to-br from-rose-500/10 via-card to-[#065F46]/10 dark:from-rose-950/35 dark:via-card dark:to-[#065F46]/20'
        }`}
      >
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm shrink-0 text-white ${
                  isIn
                    ? 'bg-gradient-to-br from-[#065F46] to-[#10B981]'
                    : 'bg-gradient-to-br from-rose-600 to-rose-500'
                }`}
              >
                <HeroIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                  Total {title}
                  {!isIn && includeEmi && emiLedger ? ' · incl. EMIs' : ''}
                </p>
                <p
                  className={`text-[28px] sm:text-3xl font-extrabold tracking-tight tabular-nums leading-tight truncate ${
                    isIn
                      ? 'text-[#065F46] dark:text-[#34D399]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatAmount(grandTotal)}
                </p>
              </div>
            </div>

            {topContributor && grandTotal > 0 && (
              <div className="shrink-0 text-right">
                <span className="inline-flex items-center gap-1 rounded-full bg-background/75 dark:bg-white/[0.06] border border-border/50 px-2.5 py-1 text-[10px] font-semibold text-foreground tabular-nums max-w-[130px] truncate">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ background: segmentColors[0] }}
                  />
                  <span className="truncate">{topContributor.name}</span>
                  <span className="text-muted-foreground">
                    {((topContributor.value / grandTotal) * 100).toFixed(0)}%
                  </span>
                </span>
              </div>
            )}
          </div>

          {/* Multi-segment allocation bar */}
          {grandTotal > 0 && compositionSegments.length > 0 && (
            <div className="space-y-2">
              <div className="h-2.5 w-full rounded-full bg-background/60 dark:bg-black/25 p-0.5 flex gap-0.5 overflow-hidden ring-1 ring-border/30">
                {compositionSegments.map((seg, idx) => {
                  const pct = Math.max(2, (seg.value / grandTotal) * 100);
                  return (
                    <div
                      key={seg.key}
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: segmentColors[idx % segmentColors.length],
                      }}
                      title={`${seg.name}: ${formatAmount(seg.value)}`}
                    />
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {compositionSegments.slice(0, 4).map((seg, idx) => (
                  <span key={seg.key} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: segmentColors[idx % segmentColors.length] }}
                    />
                    <span className="truncate max-w-[92px] font-medium text-foreground/85">{seg.name}</span>
                    <span className="tabular-nums text-[10px]">
                      {((seg.value / grandTotal) * 100).toFixed(0)}%
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Direct vs Ledgers split strip */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div className="rounded-2xl bg-background/70 dark:bg-white/[0.04] border border-border/40 px-3 py-2 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                  Direct ({items.length})
                </p>
                <p className="text-sm font-bold text-foreground tabular-nums truncate">
                  {formatAmount(directTotal)}
                </p>
              </div>
              {grandTotal > 0 && (
                <span className="text-[10px] font-semibold text-muted-foreground tabular-nums shrink-0">
                  {((directTotal / grandTotal) * 100).toFixed(0)}%
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-background/70 dark:bg-white/[0.04] border border-border/40 px-3 py-2 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                  Ledgers ({ledgers.length})
                </p>
                <p className="text-sm font-bold text-foreground tabular-nums truncate">
                  {formatAmount(ledgersTotal)}
                </p>
              </div>
              {grandTotal > 0 && (
                <span className="text-[10px] font-semibold text-muted-foreground tabular-nums shrink-0">
                  {((ledgersTotal / grandTotal) * 100).toFixed(0)}%
                </span>
              )}
            </div>
          </div>

          {/* Outgoing EMI toggle */}
          {!isIn && emiLedger && onToggleIncludeEmi && (
            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border/40">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarClock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span className="text-xs font-medium text-foreground truncate">Include EMIs</span>
                <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {formatAmount(emiRawAmount)}
                </span>
              </div>
              <Switch checked={includeEmi} onCheckedChange={onToggleIncludeEmi} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Action Bar */}
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          onClick={openAdd}
          className={`h-10 rounded-2xl border-0 shadow-sm text-xs font-semibold text-white gap-1.5 active:scale-[0.98] transition ${
            isIn
              ? 'bg-gradient-to-r from-[#065F46] via-[#059669] to-[#10B981]'
              : 'bg-gradient-to-r from-rose-600 via-rose-500 to-[#065F46]'
          }`}
        >
          <Plus className="w-4 h-4" />
          Add {itemNoun}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => setCreateOpen(true)}
          className="h-10 rounded-2xl border-border/60 bg-card/80 backdrop-blur-sm shadow-sm text-xs font-semibold gap-1.5 hover:bg-muted/60 active:scale-[0.98] transition"
        >
          <BookOpen className="w-4 h-4 text-[#10B981]" />
          New Ledger
        </Button>
      </div>

      {/* Section 1: Direct Sources / Categories */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Direct {itemNoun === 'Source' ? 'Sources' : 'Categories'}
            </h2>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-foreground/80 tabular-nums">
              {items.length}
            </span>
          </div>
          <span className="text-xs font-bold text-foreground tabular-nums">
            {formatAmount(directTotal)}
          </span>
        </div>

        {items.length === 0 ? (
          <button
            type="button"
            onClick={openAdd}
            className="w-full rounded-2xl border border-dashed border-border/70 bg-card/50 py-6 px-4 text-center hover:border-[#10B981]/50 hover:bg-[#10B981]/5 active:scale-[0.99] transition"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Plus className="w-3.5 h-3.5 text-[#10B981]" />
              Add {itemNoun}
            </div>
          </button>
        ) : (
          <Card className="rounded-3xl border border-border/50 dark:border-white/[0.07] shadow-sm bg-card overflow-hidden">
            <CardContent className="p-0 divide-y divide-border/50">
              {items.map((row) => {
                const amt = Number(row.amount || 0);
                const totalShare = grandTotal > 0 ? (amt / grandTotal) * 100 : 0;
                const barWidth = amt > 0 ? Math.max(4, (amt / maxDirectAmount) * 100) : 0;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => openRow(row)}
                    className="w-full px-3.5 py-3 flex items-center gap-3 hover:bg-muted/40 active:scale-[0.995] transition text-left"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                        isIn
                          ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                          : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {getInitials(row.name)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{row.name}</p>
                        {grandTotal > 0 && amt > 0 && (
                          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground tabular-nums">
                            {totalShare.toFixed(1)}%
                          </span>
                        )}
                      </div>
                      <div className="h-1 w-full max-w-[160px] rounded-full bg-muted/70 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isIn ? 'bg-[#10B981]' : 'bg-rose-500'
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-bold text-foreground tabular-nums">
                        {formatAmount(amt)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        )}
      </section>

      {/* Section 2: Ledgers Bento Grid */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Ledgers
            </h2>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-foreground/80 tabular-nums">
              {ledgers.length}
            </span>
          </div>
          <span className="text-xs font-bold text-foreground tabular-nums">
            {formatAmount(ledgersTotal)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {regularLedgers.map((cl) => {
            const Icon = getLedgerIcon(cl.name);
            const isProtected = protectedNames.some((p) => p.toLowerCase() === cl.name.toLowerCase());
            const settled = getFlag('settled', cl.id, year, month);
            const hidden = getFlag('hidden', cl.id, year, month);
            const effectiveAmt = getLedgerEffectiveAmount(cl);
            const entryCount = counts[cl.id] || 0;
            const sharePct = grandTotal > 0 && effectiveAmt > 0 ? (effectiveAmt / grandTotal) * 100 : 0;

            return (
              <button
                key={cl.id}
                type="button"
                onClick={() => navigate(`${basePath}/ledger/${cl.id}`)}
                className={`text-left rounded-2xl border border-border/50 dark:border-white/[0.07] bg-card p-3.5 shadow-sm hover:shadow-md hover:border-[#10B981]/35 active:scale-[0.98] transition flex flex-col justify-between gap-2.5 min-w-0 ${
                  settled || hidden ? 'opacity-65 border-dashed bg-muted/40' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isIn
                        ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                        : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {settled && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-[#065F46] dark:text-[#34D399]">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        Settled
                      </span>
                    )}
                    {!settled && hidden && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">
                        <EyeOff className="w-2.5 h-2.5" />
                        Hidden
                      </span>
                    )}
                    {!settled && !hidden && cl.synced && (
                      <span
                        className="inline-flex items-center rounded-full bg-[#10B981]/12 p-1 text-[#065F46] dark:text-[#34D399]"
                        title="Synced"
                      >
                        <Repeat className="w-2.5 h-2.5" />
                      </span>
                    )}
                    {!settled && !hidden && isProtected && (
                      <Lock className="w-3 h-3 text-muted-foreground/70" />
                    )}
                  </div>
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">{cl.name}</p>
                  <p className="text-[10px] text-muted-foreground tabular-nums mt-0.5">
                    {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
                  </p>
                </div>

                <div className="flex items-baseline justify-between gap-1.5 min-w-0 pt-0.5 border-t border-border/40">
                  <p
                    className={`text-base font-extrabold tabular-nums truncate ${
                      settled || hidden
                        ? 'text-muted-foreground line-through'
                        : isIn
                          ? 'text-[#065F46] dark:text-[#34D399]'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatAmount(effectiveAmt)}
                  </p>
                  {sharePct > 0 && (
                    <span className="text-[10px] font-semibold text-muted-foreground tabular-nums shrink-0">
                      {sharePct.toFixed(0)}%
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Dedicated Recurring EMI Card (Outgoing only) */}
        {!isIn && emiLedger && (() => {
          const settled = getFlag('settled', emiLedger.id, year, month);
          const hidden = getFlag('hidden', emiLedger.id, year, month);
          return (
            <button
              type="button"
              onClick={() => navigate(`${basePath}/ledger/${emiLedger.id}`)}
              className={`w-full text-left rounded-2xl border border-[#10B981]/25 bg-gradient-to-r from-card via-card to-[#10B981]/10 dark:to-[#065F46]/20 p-3.5 shadow-sm hover:shadow-md active:scale-[0.99] transition flex items-center justify-between gap-3 ${
                settled || hidden ? 'opacity-65 border-dashed' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">EMIs</p>
                    <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                      {settled ? 'Settled' : hidden ? 'Hidden' : 'Recurring'}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                    {emiEntryCount} {emiEntryCount === 1 ? 'entry' : 'entries'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`text-base font-extrabold tabular-nums ${
                    settled || hidden
                      ? 'text-muted-foreground line-through'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatAmount(emiEffectiveAmount)}
                </span>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </div>
            </button>
          );
        })()}
      </section>

      <EntryDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        kind={isIn ? 'incoming' : 'outgoing'}
        value={detail}
        onSave={onSaveItem}
        onDelete={activeId ? () => onDeleteItem(activeId) : undefined}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>New Custom Ledger</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              placeholder="Ledger name"
              value={newLedgerName}
              onChange={(e) => setNewLedgerName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateLedger();
              }}
              autoFocus
            />
            <Button
              onClick={handleCreateLedger}
              disabled={!newLedgerName.trim() || createLedgerPending}
              className="w-full rounded-xl"
            >
              Create
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
