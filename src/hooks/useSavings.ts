import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { recordAction } from '@/lib/actionHistory';

export interface Savings {
  id: string;
  type: string;
  name: string;
  month: number;
  year: number;
  amount_invested: number;
  current_value: number;
  notes: string | null;
  sort_order: number;
}

export const SAVINGS_TYPES = ['PF', 'SIP', 'Stocks', 'Mutual Funds', 'FD', 'Crypto', 'Other'];

// ---- Custom investment type categories -------------------------------------
// When a user saves an entry under "Other" with a name, that name becomes its
// own investment type category everywhere. The list of created types is kept
// per device so the Type dropdown offers them again even after entries change.
const CUSTOM_TYPES_KEY = 'bwm_custom_savings_types';

export function getCustomSavingsTypes(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TYPES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((t: unknown) => typeof t === 'string' && t.trim()) : [];
  } catch { return []; }
}

export function addCustomSavingsType(t: string) {
  const name = t.trim();
  if (!name || SAVINGS_TYPES.includes(name)) return;
  const cur = getCustomSavingsTypes();
  if (cur.includes(name)) return;
  try { localStorage.setItem(CUSTOM_TYPES_KEY, JSON.stringify([...cur, name])); } catch { /* ignore */ }
}

/** Type options for the add/edit form: defaults + custom types + types in use. */
export function collectSavingsTypes(rows?: { type: string }[]): string[] {
  const set = new Set(SAVINGS_TYPES);
  getCustomSavingsTypes().forEach(t => set.add(t));
  rows?.forEach(r => { if (r.type && r.type !== 'Emergency Fund') set.add(r.type); });
  return [...set];
}

export function useSavings(month?: number, year?: number) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const m = month ?? new Date().getMonth() + 1;
  const y = year ?? new Date().getFullYear();

  const query = useQuery({
    queryKey: ['savings', user?.id, m, y],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('savings')
        .select('*')
        .eq('month', m)
        .eq('year', y)
        .order('sort_order');
      if (error) throw error;
      return data as Savings[];
    },
    enabled: !!user,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['savings'] });
    queryClient.invalidateQueries({ queryKey: ['savings_all'] });
  };

  const add = useMutation({
    mutationFn: async (row: Omit<Savings, 'id' | 'sort_order'>) => {
      const { data: ins, error } = await supabase.from('savings').insert({
        ...row, user_id: user!.id, sort_order: (query.data?.length || 0),
      }).select().single();
      if (error) throw error;
      recordAction(`Added savings · ${row.name}`,
        { kind: 'insert', table: 'savings', row: ins },
        { kind: 'delete', table: 'savings', row: { id: ins.id } });
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async (row: Savings) => {
      const { id, ...rest } = row;
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('savings').update(rest).eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Edited savings · ${prev.name}`,
        { kind: 'update', table: 'savings', id, set: rest, prev },
        { kind: 'update', table: 'savings', id, set: prev, prev: rest as any });
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('savings').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted savings · ${prev.name}`,
        { kind: 'delete', table: 'savings', row: prev },
        { kind: 'insert', table: 'savings', row: prev });
    },
    onSuccess: invalidate,
  });

  return { ...query, add, update, remove };
}

export function useAllSavings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['savings_all', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('savings').select('*').order('year', { ascending: false }).order('month', { ascending: false });
      if (error) throw error;
      return data as Savings[];
    },
    enabled: !!user,
  });
}
