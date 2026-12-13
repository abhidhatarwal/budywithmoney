import { useSyncExternalStore } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { setFlag, type LedgerMonthFlag } from '@/lib/ledgerMonthFlags';

/**
 * Client-side action history for undo/redo (max 50 moves, per user, localStorage-backed).
 *
 * Every tracked mutation records a serializable pair of operations:
 *  - `forward`: what the user's action did
 *  - `inverse`: what undo must do to reverse it
 * Undo applies `inverse` and pushes the action to the redo stack; redo applies `forward`.
 */
export type Op =
  | { kind: 'insert'; table: string; row: Record<string, any> }
  | { kind: 'update'; table: string; id: string; set: Record<string, any>; prev: Record<string, any> }
  | { kind: 'delete'; table: string; row: Record<string, any> }
  | { kind: 'adjust'; table: 'incoming' | 'outgoing' | 'ledger_entries'; id: string; delta: number }
  | { kind: 'ledger_flag'; ledgerId: string; year: number; month: number; flag: LedgerMonthFlag; value: boolean };

export type Ops = Op | Op[];

export interface HistoryAction {
  id: string;
  ts: number;
  label: string;
  forward: Ops;
  inverse: Ops;
}

const MAX_ACTIONS = 50;

const TABLE_LABELS: Record<string, string> = {
  transactions: 'transaction',
  savings: 'savings entry',
  ledger_entries: 'ledger entry',
  ledger_adjustments: 'ledger adjustment',
  incoming: 'incoming',
  outgoing: 'outgoing',
  salary_budget: 'budget row',
  custom_ledgers: 'ledger',
  net_worth_items: 'net worth item',
  big_spendings: 'big spending',
  big_spending_categories: 'big spending category',
};

function labelForTable(t: string) {
  return TABLE_LABELS[t] || t;
}

function rowName(row: Record<string, any> | undefined): string {
  if (!row) return '';
  const name = row.category_name || row.category || row.source || row.name || row.person_name || row.label || '';
  const amount = row.amount !== undefined ? row.amount : row.amount_invested;
  const bits: string[] = [];
  if (name) bits.push(String(name));
  if (amount !== undefined && amount !== null && amount !== '') bits.push(String(amount));
  return bits.join(' · ');
}

/** Human description of what applying these ops changes. */
export function describeOps(ops: Ops): string {
  const list = Array.isArray(ops) ? ops : [ops];
  if (list.length === 0) return 'No changes';
  if (list.every(op => op.kind === 'ledger_flag')) return 'Updated month-specific ledger setting';

  const rowOps = list.filter((op): op is Extract<Op, { kind: 'insert' | 'update' | 'delete' }> =>
    op.kind === 'insert' || op.kind === 'update' || op.kind === 'delete'
  );
  const adjustOps = list.filter((op): op is Extract<Op, { kind: 'adjust' }> => op.kind === 'adjust');

  if (rowOps.length === 0 && adjustOps.length > 0) {
    return `Adjusted ${adjustOps.length} linked ${adjustOps.length > 1 ? 'balances' : 'balance'}`;
  }

  const counts: Record<'insert' | 'update' | 'delete', number> = { insert: 0, update: 0, delete: 0 };
  for (const op of rowOps) counts[op.kind] += 1;
  const parts: string[] = [];
  if (counts.insert) parts.push(`restored ${counts.insert} ${counts.insert > 1 ? 'records' : 'record'}`);
  if (counts.delete) parts.push(`removed ${counts.delete} ${counts.delete > 1 ? 'records' : 'record'}`);
  if (counts.update) parts.push(`updated ${counts.update} ${counts.update > 1 ? 'records' : 'record'}`);
  if (adjustOps.length) parts.push(`adjusted ${adjustOps.length} linked ${adjustOps.length > 1 ? 'balances' : 'balance'}`);

  const first = rowOps[0];
  const detail = rowName(first.kind === 'update' ? first.set : first.row);
  return `${parts.join(', ')}${detail ? ` — ${labelForTable(first.table)} ${detail}` : ''}`;
}

export function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  } catch { /* ignore */ }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface HistoryState {
  undo: HistoryAction[];
  redo: HistoryAction[];
}

let state: HistoryState = { undo: [], redo: [] };
let uid: string | null = null;
const listeners = new Set<() => void>();

function keyFor(u: string) {
  return `bwm_action_history_${u}`;
}

function load(u: string | null): HistoryState {
  if (!u) return { undo: [], redo: [] };
  try {
    const raw = localStorage.getItem(keyFor(u));
    if (!raw) return { undo: [], redo: [] };
    const parsed = JSON.parse(raw);
    return {
      undo: Array.isArray(parsed.undo) ? parsed.undo : [],
      redo: Array.isArray(parsed.redo) ? parsed.redo : [],
    };
  } catch {
    return { undo: [], redo: [] };
  }
}

function persist() {
  if (!uid) return;
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify(state));
  } catch { /* quota — ignore */ }
}

function emit() {
  listeners.forEach(l => l());
}

/** Call when the signed-in user changes (app bootstrap). */
export function actionHistoryUser(u: string | null) {
  if (u === uid) return;
  uid = u;
  state = load(u);
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

function getSnapshot() {
  return state;
}

export function useHistoryState(): HistoryState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Record a completed mutation so it can be undone/redone. */
export function recordAction(label: string, forward: Ops, inverse: Ops) {
  const action: HistoryAction = { id: newId(), ts: Date.now(), label, forward, inverse };
  state = {
    undo: [...state.undo, action].slice(-MAX_ACTIONS),
    redo: [],
  };
  persist();
  emit();
}

async function applyOps(ops: Ops) {
  const list = Array.isArray(ops) ? ops : [ops];
  for (const op of list) {
    if (op.kind === 'ledger_flag') {
      setFlag(op.flag, op.ledgerId, op.year, op.month, op.value);
    } else if (op.kind === 'adjust') {
      const { data: row, error: fetchErr } = await supabase
        .from(op.table as any)
        .select('amount')
        .eq('id', op.id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (row) {
        const nextAmount = Number((Number((row as any).amount) + op.delta).toFixed(3));
        const { error } = await supabase
          .from(op.table as any)
          .update({ amount: nextAmount } as any)
          .eq('id', op.id);
        if (error) throw error;
      }
    } else if (op.kind === 'insert') {
      const { error } = await supabase.from(op.table as any).insert(op.row as any);
      if (error) throw error;
    } else if (op.kind === 'update') {
      const { error } = await supabase.from(op.table as any).update(op.set as any).eq('id', op.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from(op.table as any).delete().eq('id', op.row.id);
      if (error) throw error;
    }
  }
}

export interface HistoryResult {
  label: string;
  change: string;
  at: number;
}

export async function undo(): Promise<HistoryResult | null> {
  const action = state.undo[state.undo.length - 1];
  if (!action) return null;
  await applyOps(action.inverse);
  state = {
    undo: state.undo.slice(0, -1),
    redo: [...state.redo, action].slice(-MAX_ACTIONS),
  };
  persist();
  emit();
  return { label: action.label, change: describeOps(action.inverse), at: Date.now() };
}

export async function redo(): Promise<HistoryResult | null> {
  const action = state.redo[state.redo.length - 1];
  if (!action) return null;
  await applyOps(action.forward);
  state = {
    undo: [...state.undo, action].slice(-MAX_ACTIONS),
    redo: state.redo.slice(0, -1),
  };
  persist();
  emit();
  return { label: action.label, change: describeOps(action.forward), at: Date.now() };
}

export function clearHistoryForTests() {
  state = { undo: [], redo: [] };
  uid = null;
  emit();
}
