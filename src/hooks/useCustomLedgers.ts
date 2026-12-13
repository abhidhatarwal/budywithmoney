import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface CustomLedger {
  id: string;
  user_id: string;
  name: string;
  side: 'in' | 'out';
  created_at: string;
  hidden?: boolean;
  synced?: boolean;
}

export const PROTECTED_IN = ['Bank Accounts', 'Vouchers', 'Lended'];
export const PROTECTED_OUT = ['Credit Card Bills', 'Borrowed', 'EMIs'];
export const EMI_LEDGER_NAME = 'EMIs';
export const isEmiLedger = (name: string) => name.trim().toLowerCase() === EMI_LEDGER_NAME.toLowerCase();

export function useCustomLedgers(side: 'in' | 'out') {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['custom_ledgers', user?.id, side],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('custom_ledgers' as any)
        .select('*')
        .eq('side', side)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data as unknown) as CustomLedger[];
    },
    enabled: !!user,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['custom_ledgers'] });

  const add = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from('custom_ledgers' as any).insert({
        user_id: user!.id, name, side,
      } as any);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const rename = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from('custom_ledgers' as any).update({ name } as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('custom_ledgers' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  // Auto-seed protected default ledgers (one-time per user/side)
  useEffect(() => {
    if (!query.data || !user) return;
    const required = side === 'in' ? PROTECTED_IN : PROTECTED_OUT;
    const existing = new Set(query.data.map(l => l.name.toLowerCase()));
    const missing = required.filter(n => !existing.has(n.toLowerCase()));
    missing.forEach(n => add.mutate(n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, user, side]);

  return { ...query, add, rename, remove };
}

export function useCustomLedgerEntries(customLedgerId: string | null, start?: Date, end?: Date) {
  const { user } = useAuth();
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const startStr = start ? fmt(start) : undefined;
  const endStr = end ? fmt(end) : undefined;
  return useQuery({
    queryKey: ['custom_ledger_entries', user?.id, customLedgerId, startStr ?? 'all', endStr ?? 'all'],
    queryFn: async () => {
      if (!customLedgerId) return [] as any[];
      let q = supabase.from('ledger_entries' as any).select('*').eq('custom_ledger_id', customLedgerId);
      if (startStr) q = q.gte('date', startStr);
      if (endStr) q = q.lt('date', endStr);
      const { data, error } = await q;
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user && !!customLedgerId,
  });
}
