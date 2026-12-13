import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { recordAction, type Op } from '@/lib/actionHistory';

export interface SalaryBudget {
  id: string;
  source: string;
  planned: number;
  sort_order: number;
  month: number;
  year: number;
  is_default?: boolean;
}

export interface PersonOwed {
  id: string;
  name: string;
  amount: number;
}

export interface IncomingRow {
  id: string;
  source: string;
  amount: number;
  sort_order: number;
  month: number;
  year: number;
  is_default?: boolean;
  kind?: string; // 'standard' | 'bank' | 'from_others'
  people?: PersonOwed[];
}

export interface OutgoingRow {
  id: string;
  category: string;
  amount: number;
  sort_order: number;
  month: number;
  year: number;
  is_default?: boolean;
  kind?: string; // 'standard' | 'credit_card'
}

export interface Transaction {
  id: string;
  category_id: string | null;
  category_name: string;
  date: string;
  amount: number;
  payment_method: string;
  notes: string | null;
  deduct_from_id?: string | null;
  deduct_from_name?: string | null;
  to_be_paid_id?: string | null;
  to_be_paid_name?: string | null;
  receipt_image_url?: string | null;
}

const DEFAULT_BUDGET_ROWS = [
  { source: 'Rent' },
  { source: 'Electricity Bill' },
  { source: 'PF' },
  { source: 'Investment' },
  { source: 'Transportation' },
  { source: 'Food' },
];

const DEFAULT_INCOMING_ROWS: { source: string; kind: string }[] = [];
const DEFAULT_OUTGOING_ROWS: { category: string; kind: string }[] = [];

export function useSalaryBudget(month?: number, year?: number) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const m = month ?? new Date().getMonth() + 1;
  const y = year ?? new Date().getFullYear();

  const query = useQuery({
    queryKey: ['salary_budget', user?.id, m, y],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('salary_budget').select('*').eq('month', m).eq('year', y).order('sort_order');
      if (error) throw error;
      if (data.length === 0 && user) {
        const rows = DEFAULT_BUDGET_ROWS.map((r, i) => ({
          user_id: user.id, source: r.source, planned: 0, sort_order: i, month: m, year: y, is_default: true,
        }));
        const { data: inserted, error: insertError } = await supabase.from('salary_budget').insert(rows).select();
        if (insertError) throw insertError;
        return inserted as SalaryBudget[];
      }
      return data as SalaryBudget[];
    },
    enabled: !!user,
  });

  const upsert = useMutation({
    mutationFn: async (row: Partial<SalaryBudget> & { id?: string }) => {
      if (row.id) {
        const prev = query.data?.find(r => r.id === row.id);
        const { error } = await supabase.from('salary_budget').update({ source: row.source, planned: row.planned }).eq('id', row.id);
        if (error) throw error;
        if (prev) recordAction(`Edited budget row · ${row.source}`,
          { kind: 'update', table: 'salary_budget', id: row.id, set: { source: row.source, planned: row.planned }, prev },
          { kind: 'update', table: 'salary_budget', id: row.id, set: prev, prev: { source: row.source, planned: row.planned } });
      } else {
        const { data: ins, error } = await supabase.from('salary_budget').insert({ user_id: user!.id, source: row.source || 'New Category', planned: row.planned || 0, sort_order: (query.data?.length || 0), month: m, year: y }).select().single();
        if (error) throw error;
        recordAction(`Added budget row · ${row.source}`,
          { kind: 'insert', table: 'salary_budget', row: ins },
          { kind: 'delete', table: 'salary_budget', row: { id: ins.id } });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary_budget'] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('salary_budget').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted budget row · ${prev.source}`,
        { kind: 'delete', table: 'salary_budget', row: prev },
        { kind: 'insert', table: 'salary_budget', row: prev });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary_budget'] }),
  });

  return { ...query, upsert, remove };
}

export function useIncoming(month?: number, year?: number) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const m = month ?? new Date().getMonth() + 1;
  const y = year ?? new Date().getFullYear();

  const query = useQuery({
    queryKey: ['incoming', user?.id, m, y],
    queryFn: async () => {
      const { data, error } = await supabase.from('incoming').select('*').eq('month', m).eq('year', y).order('sort_order');
      if (error) throw error;
      if (data.length === 0 && user) {
        // Seed defaults. For "From Others", carry forward people list from previous month.
        const prevM = m === 1 ? 12 : m - 1;
        const prevY = m === 1 ? y - 1 : y;
        const { data: prev } = await supabase.from('incoming').select('*').eq('month', prevM).eq('year', prevY).eq('kind', 'from_others');
        const carriedPeople = (prev && prev.length > 0) ? (prev[0] as any).people || [] : [];
        const carriedPeopleTotal = (carriedPeople as PersonOwed[]).reduce((s, p) => s + Number(p.amount || 0), 0);

        const rows = DEFAULT_INCOMING_ROWS.map((r, i) => ({
          user_id: user.id,
          source: r.source,
          amount: r.kind === 'from_others' ? carriedPeopleTotal : 0,
          sort_order: i,
          month: m,
          year: y,
          is_default: true,
          kind: r.kind,
          people: r.kind === 'from_others' ? carriedPeople : [],
        }));
        const { data: inserted, error: insertError } = await supabase.from('incoming').insert(rows).select();
        if (insertError) throw insertError;
        return inserted as unknown as IncomingRow[];
      }
      return data as unknown as IncomingRow[];
    },
    enabled: !!user,
  });

  const upsert = useMutation({
    mutationFn: async (row: Partial<IncomingRow> & { id?: string }) => {
      if (row.id) {
        const update: any = { source: row.source, amount: row.amount };
        if (row.people !== undefined) update.people = row.people;
        const prev = query.data?.find(r => r.id === row.id);
        const { error } = await supabase.from('incoming').update(update).eq('id', row.id);
        if (error) throw error;
        if (prev) recordAction(`Edited incoming · ${row.source}`,
          { kind: 'update', table: 'incoming', id: row.id, set: update, prev },
          { kind: 'update', table: 'incoming', id: row.id, set: prev, prev: update });
      } else {
        const { data: ins, error } = await supabase.from('incoming').insert({ user_id: user!.id, source: row.source || 'New Source', amount: row.amount || 0, sort_order: (query.data?.length || 0), month: m, year: y }).select().single();
        if (error) throw error;
        recordAction(`Added incoming · ${row.source}`,
          { kind: 'insert', table: 'incoming', row: ins },
          { kind: 'delete', table: 'incoming', row: { id: ins.id } });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['incoming'] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('incoming').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted incoming · ${prev.source}`,
        { kind: 'delete', table: 'incoming', row: prev },
        { kind: 'insert', table: 'incoming', row: prev });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['incoming'] }),
  });

  return { ...query, upsert, remove };
}

export function useOutgoing(month?: number, year?: number) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const m = month ?? new Date().getMonth() + 1;
  const y = year ?? new Date().getFullYear();

  const query = useQuery({
    queryKey: ['outgoing', user?.id, m, y],
    queryFn: async () => {
      const { data, error } = await supabase.from('outgoing').select('*').eq('month', m).eq('year', y).order('sort_order');
      if (error) throw error;
      if (data.length === 0 && user) {
        const rows = DEFAULT_OUTGOING_ROWS.map((r, i) => ({
          user_id: user.id, category: r.category, amount: 0, sort_order: i, month: m, year: y, is_default: true, kind: r.kind,
        }));
        const { data: inserted, error: insertError } = await supabase.from('outgoing').insert(rows).select();
        if (insertError) throw insertError;
        return inserted as OutgoingRow[];
      }
      return data as OutgoingRow[];
    },
    enabled: !!user,
  });

  const upsert = useMutation({
    mutationFn: async (row: Partial<OutgoingRow> & { id?: string }) => {
      if (row.id) {
        const prev = query.data?.find(r => r.id === row.id);
        const { error } = await supabase.from('outgoing').update({ category: row.category, amount: row.amount }).eq('id', row.id);
        if (error) throw error;
        if (prev) recordAction(`Edited outgoing · ${row.category}`,
          { kind: 'update', table: 'outgoing', id: row.id, set: { category: row.category, amount: row.amount }, prev },
          { kind: 'update', table: 'outgoing', id: row.id, set: prev, prev: { category: row.category, amount: row.amount } });
      } else {
        const { data: ins, error } = await supabase.from('outgoing').insert({ user_id: user!.id, category: row.category || 'New Category', amount: row.amount || 0, sort_order: (query.data?.length || 0), month: m, year: y }).select().single();
        if (error) throw error;
        recordAction(`Added outgoing · ${row.category}`,
          { kind: 'insert', table: 'outgoing', row: ins },
          { kind: 'delete', table: 'outgoing', row: { id: ins.id } });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['outgoing'] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const prev = query.data?.find(r => r.id === id);
      const { error } = await supabase.from('outgoing').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(`Deleted outgoing · ${prev.category}`,
        { kind: 'delete', table: 'outgoing', row: prev },
        { kind: 'insert', table: 'outgoing', row: prev });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['outgoing'] }),
  });

  return { ...query, upsert, remove };
}

function fmt(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Cycle-aware transactions hook.
 * If `cycleStart`/`cycleEnd` provided, filter by those (inclusive start, exclusive end).
 * Otherwise fall back to month/year calendar window.
 */
export function useTransactions(month?: number, year?: number, cycleStart?: Date, cycleEnd?: Date) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const m = month ?? new Date().getMonth() + 1;
  const y = year ?? new Date().getFullYear();

  const startDate = cycleStart ? fmt(cycleStart) : `${y}-${String(m).padStart(2, '0')}-01`;
  const endDate = cycleEnd ? fmt(cycleEnd) : (m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`);

  const query = useQuery({
    queryKey: ['transactions', user?.id, startDate, endDate],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transactions').select('*').eq('is_unsettled', false).gte('date', startDate).lt('date', endDate).order('date', { ascending: false });
      if (error) throw error;
      return data as Transaction[];
    },
    enabled: !!user,
  });

  // Apply linked-row side effects (deduct from incoming/ledger_entries, add to outgoing/ledger_entries)
  // and return reversible adjust ops so undo/redo restores linked balances accurately.
  const applyLinks = async (
    deductFromId: string | null | undefined,
    toBePaidId: string | null | undefined,
    amount: number,
    sign: 1 | -1,
  ): Promise<Op[]> => {
    const ops: Op[] = [];
    if (deductFromId) {
      const delta = -sign * amount;
      const { data: row } = await supabase.from('incoming').select('amount').eq('id', deductFromId).maybeSingle();
      if (row) {
        await supabase.from('incoming').update({ amount: Number(row.amount) + delta }).eq('id', deductFromId);
        ops.push({ kind: 'adjust', table: 'incoming', id: deductFromId, delta });
      } else {
        const { data: entry } = await supabase.from('ledger_entries' as any).select('amount').eq('id', deductFromId).maybeSingle();
        if (entry) {
          await supabase.from('ledger_entries' as any).update({ amount: Number((entry as any).amount) + delta } as any).eq('id', deductFromId);
          ops.push({ kind: 'adjust', table: 'ledger_entries', id: deductFromId, delta });
        }
      }
    }
    if (toBePaidId) {
      const delta = sign * amount;
      const { data: row } = await supabase.from('outgoing').select('amount').eq('id', toBePaidId).maybeSingle();
      if (row) {
        await supabase.from('outgoing').update({ amount: Number(row.amount) + delta }).eq('id', toBePaidId);
        ops.push({ kind: 'adjust', table: 'outgoing', id: toBePaidId, delta });
      } else {
        const { data: entry } = await supabase.from('ledger_entries' as any).select('amount').eq('id', toBePaidId).maybeSingle();
        if (entry) {
          await supabase.from('ledger_entries' as any).update({ amount: Number((entry as any).amount) + delta } as any).eq('id', toBePaidId);
          ops.push({ kind: 'adjust', table: 'ledger_entries', id: toBePaidId, delta });
        }
      }
    }
    return ops;
  };

  const invertAdjustOps = (ops: Op[]): Op[] =>
    ops.map(op => (op.kind === 'adjust' ? { ...op, delta: -op.delta } : op));

  const add = useMutation({
    mutationFn: async (row: Omit<Transaction, 'id'>) => {
      const { data: ins, error } = await supabase.from('transactions').insert({ ...row, user_id: user!.id }).select().single();
      if (error) throw error;
      const linkOps = await applyLinks(row.deduct_from_id, row.to_be_paid_id, Number(row.amount), 1);
      recordAction(
        `Added transaction · ${row.category_name}`,
        [{ kind: 'insert', table: 'transactions', row: ins }, ...linkOps],
        [...invertAdjustOps(linkOps), { kind: 'delete', table: 'transactions', row: { id: ins.id } }],
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['incoming'] });
      queryClient.invalidateQueries({ queryKey: ['outgoing'] });
      queryClient.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
      queryClient.invalidateQueries({ queryKey: ['custom_ledger_entries'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
    },
  });

  const update = useMutation({
    mutationFn: async (row: Transaction) => {
      // Reverse old links, apply new
      const { data: old } = await supabase.from('transactions').select('*').eq('id', row.id).maybeSingle();
      const reverseOldOps = old
        ? await applyLinks((old as any).deduct_from_id, (old as any).to_be_paid_id, Number(old.amount), -1)
        : [];
      const { id, ...rest } = row;
      const { error } = await supabase.from('transactions').update(rest).eq('id', id);
      if (error) throw error;
      const applyNewOps = await applyLinks(row.deduct_from_id, row.to_be_paid_id, Number(row.amount), 1);
      if (old) {
        recordAction(
          `Edited transaction · ${row.category_name}`,
          [...reverseOldOps, { kind: 'update', table: 'transactions', id, set: rest, prev: old }, ...applyNewOps],
          [...invertAdjustOps(applyNewOps), { kind: 'update', table: 'transactions', id, set: old, prev: rest }, ...invertAdjustOps(reverseOldOps)],
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['incoming'] });
      queryClient.invalidateQueries({ queryKey: ['outgoing'] });
      queryClient.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
      queryClient.invalidateQueries({ queryKey: ['custom_ledger_entries'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data: old } = await supabase.from('transactions').select('*').eq('id', id).maybeSingle();
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
      if (old) {
        const unlinkOps = await applyLinks((old as any).deduct_from_id, (old as any).to_be_paid_id, Number(old.amount), -1);
        recordAction(
          `Deleted transaction · ${(old as any).category_name}`,
          [{ kind: 'delete', table: 'transactions', row: old }, ...unlinkOps],
          [...invertAdjustOps(unlinkOps), { kind: 'insert', table: 'transactions', row: old }],
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['incoming'] });
      queryClient.invalidateQueries({ queryKey: ['outgoing'] });
      queryClient.invalidateQueries({ queryKey: ['custom_ledger_totals'] });
      queryClient.invalidateQueries({ queryKey: ['custom_ledger_entries'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
    },
  });

  return { ...query, add, update, remove };
}

export function useActualByCategory(transactions: Transaction[] | undefined) {
  const map: Record<string, number> = {};
  if (transactions) {
    for (const t of transactions) {
      const key = t.category_name;
      map[key] = (map[key] || 0) + Number(t.amount);
    }
  }
  return map;
}

export function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
}
