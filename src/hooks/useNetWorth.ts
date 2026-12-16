import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { useAllSavings } from '@/hooks/useSavings';
import { recordAction } from '@/lib/actionHistory';
import {
  savingsByType, buildAppSources, buildNetWorthRows, computeNetWorth,
  type NetWorthItemRecord, type NetWorthAppSource, type NetWorthRow,
} from '@/lib/netWorth';

export interface NetWorthItem {
  id: string;
  user_id: string;
  kind: 'asset' | 'liability';
  source: 'app' | 'manual';
  item_key: string | null;
  label: string;
  amount: number;
  included: boolean;
  amount_override?: boolean;
  created_at: string;
}

interface AppUpsert {
  item_key: string;
  label?: string;
  kind?: 'asset' | 'liability';
  included?: boolean;
  amount?: number;
  amount_override?: boolean;
}

export function useNetWorthData() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { project } = useCurrentValue();
  const { filterVisible } = useInvestmentPrefs();
  const { isEnabled } = usePageAccess();
  const { data: allSavings, isLoading: savingsLoading } = useAllSavings();

  const query = useQuery({
    queryKey: ['net_worth_items', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('net_worth_items' as any)
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data as unknown) as NetWorthItem[];
    },
    enabled: !!user,
  });

  const ledgerQ = useQuery({
    queryKey: ['networth_ledger_sums', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('ledger_entries' as any).select('ledger_type, amount, is_settled');
      if (error) throw error;
      let lended = 0;
      let borrowed = 0;
      (data as any[]).forEach(r => {
        if (r.is_settled) return;
        const a = Number(r.amount) || 0;
        if (r.ledger_type === 'lended') lended += a;
        else if (r.ledger_type === 'borrowed') borrowed += a;
      });
      return { lended, borrowed };
    },
    enabled: !!user,
  });

  const items = query.data;
  const savingsEnabled = isEnabled('savings');
  const incomingEnabled = isEnabled('incoming');
  const outgoingEnabled = isEnabled('outgoing');
  const appSources: NetWorthAppSource[] = useMemo(() => {
    const visibleSavings = savingsEnabled ? filterVisible(allSavings) : [];
    const byType = savingsByType(visibleSavings, (amt, month, year, type) => project(amt, month, year, type));
    return buildAppSources(byType, {
      lended: incomingEnabled ? ledgerQ.data?.lended ?? 0 : 0,
      borrowed: outgoingEnabled ? ledgerQ.data?.borrowed ?? 0 : 0,
    }).filter(src => {
      if (src.key.startsWith('savings:')) return savingsEnabled;
      if (src.key === 'ledger:lended') return incomingEnabled;
      if (src.key === 'ledger:borrowed') return outgoingEnabled;
      return true;
    });
  }, [allSavings, ledgerQ.data, project, savingsEnabled, incomingEnabled, outgoingEnabled, filterVisible]);

  const rows: NetWorthRow[] = useMemo(
    () => buildNetWorthRows(appSources, items as unknown as NetWorthItemRecord[] | undefined),
    [appSources, items],
  );
  const totals = useMemo(() => computeNetWorth(rows), [rows]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['net_worth_items'] });

  const upsertAppItem = useMutation({
    mutationFn: async (row: AppUpsert) => {
      if (!user) throw new Error('Please sign in');
      const { data: existing } = await supabase
        .from('net_worth_items' as any)
        .select('id')
        .eq('item_key', row.item_key)
        .eq('source', 'app')
        .maybeSingle();
      if (existing) {
        const patch: Record<string, unknown> = {};
        if (row.label !== undefined) patch.label = row.label;
        if (row.kind !== undefined) patch.kind = row.kind;
        if (row.included !== undefined) patch.included = row.included;
        if (row.amount !== undefined) patch.amount = row.amount;
        if (row.amount_override !== undefined) patch.amount_override = row.amount_override;
        const { error } = await supabase.from('net_worth_items' as any).update(patch as any).eq('id', (existing as any).id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('net_worth_items' as any).insert({
          user_id: user.id, source: 'app', item_key: row.item_key,
          label: row.label ?? row.item_key, kind: row.kind ?? 'asset',
          amount: row.amount ?? 0, amount_override: row.amount_override ?? false,
          included: row.included ?? true,
        } as any);
        if (error) throw error;
      }
    },
    onSuccess: invalidate,
  });

  const addManual = useMutation({
    mutationFn: async (row: { label: string; kind: 'asset' | 'liability'; amount: number; included?: boolean }) => {
      if (!user) throw new Error('Please sign in');
      const { data: ins, error } = await supabase.from('net_worth_items' as any).insert({
        user_id: user.id, source: 'manual', item_key: null,
        label: row.label, kind: row.kind, amount: row.amount, included: row.included ?? true,
      } as any).select().single();
      if (error) throw error;
      recordAction(`Added net worth item · ${row.label}`,
        { kind: 'insert', table: 'net_worth_items', row: ins },
        { kind: 'delete', table: 'net_worth_items', row: { id: (ins as any).id } });
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async (row: Partial<NetWorthItem> & { id: string }) => {
      const { id, ...rest } = row;
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('net_worth_items' as any).update(rest as any).eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Edited net worth item · ${prev.label}`,
        { kind: 'update', table: 'net_worth_items', id, set: rest as any, prev },
        { kind: 'update', table: 'net_worth_items', id, set: prev, prev: rest as any });
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('net_worth_items' as any).delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted net worth item · ${prev.label}`,
        { kind: 'delete', table: 'net_worth_items', row: prev },
        { kind: 'insert', table: 'net_worth_items', row: prev });
    },
    onSuccess: invalidate,
  });

  return {
    ...query,
    items, appSources, rows, totals,
    loading: query.isLoading || savingsLoading || ledgerQ.isLoading,
    ledgerQ,
    upsertAppItem, addManual, update, remove,
  };
}

// Lightweight summary for dashboard cards.
export function useNetWorthSummary() {
  const nw = useNetWorthData();
  return {
    net: nw.totals.net,
    assets: nw.totals.assets,
    liabilities: nw.totals.liabilities,
    loading: nw.loading,
  };
}
