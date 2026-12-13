import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { recordAction } from '@/lib/actionHistory';

export interface LedgerEntry {
  id: string;
  user_id: string;
  ledger_type: 'borrowed' | 'lended';
  person_name: string;
  amount: number;
  date: string;
  notes: string | null;
  group_name: string | null;
  is_settled: boolean;
  created_at: string;
}

function fmt(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Ledger entries scoped to a date window (inclusive start, exclusive end).
 * If `start`/`end` are omitted, returns all entries (used for global views).
 */
export function useLedger(type: 'borrowed' | 'lended', start?: Date, end?: Date) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const startStr = start ? fmt(start) : undefined;
  const endStr = end ? fmt(end) : undefined;

  const query = useQuery({
    queryKey: ['ledger', user?.id, type, startStr ?? 'all', endStr ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('ledger_entries' as any).select('*').eq('ledger_type', type);
      if (startStr) q = q.gte('date', startStr);
      if (endStr) q = q.lt('date', endStr);
      const { data, error } = await q.order('date', { ascending: false });
      if (error) throw error;
      return (data as unknown) as LedgerEntry[];
    },
    enabled: !!user,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['ledger'] });

  const add = useMutation({
    mutationFn: async (row: { person_name: string; amount: number; date: string; notes?: string | null; group_name?: string | null }) => {
      const { data: ins, error } = await supabase.from('ledger_entries' as any).insert({
        user_id: user!.id, ledger_type: type, person_name: row.person_name,
        amount: row.amount, date: row.date, notes: row.notes ?? null,
        group_name: row.group_name ?? null,
      } as any).select().single();
      if (error) throw error;
      const created = ins as unknown as LedgerEntry;
      recordAction(`Added ledger entry · ${row.person_name}`,
        { kind: 'insert', table: 'ledger_entries', row: created },
        { kind: 'delete', table: 'ledger_entries', row: { id: created.id } });
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async (row: Partial<LedgerEntry> & { id: string }) => {
      const { id, ...rest } = row;
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('ledger_entries' as any).update(rest as any).eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Edited ledger entry · ${prev.person_name}`,
        { kind: 'update', table: 'ledger_entries', id, set: rest as any, prev },
        { kind: 'update', table: 'ledger_entries', id, set: prev, prev: rest as any });
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('ledger_entries' as any).delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted ledger entry · ${prev.person_name}`,
        { kind: 'delete', table: 'ledger_entries', row: prev },
        { kind: 'insert', table: 'ledger_entries', row: prev });
    },
    onSuccess: invalidate,
  });

  const total = (query.data || []).reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);

  return { ...query, add, update, remove, total };
}
