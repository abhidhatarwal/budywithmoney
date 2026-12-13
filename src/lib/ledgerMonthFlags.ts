// Per-month flags for ledgers ("Hide from calculations (this month)" and
// "Settled this month"). Synced across devices through the ledger_month_flags
// table; localStorage stays as an offline cache and one-time legacy import.
// Consumers keep the same synchronous API as before.

import { supabase } from '@/integrations/supabase/client';

export type LedgerMonthFlag = 'hidden' | 'settled' | 'removed';

export const LEDGER_FLAGS_CHANGED = 'ledger-flags-changed';

export const flagKey = (kind: LedgerMonthFlag, ledgerId: string, year: number, month: number) =>
  `ledger_${kind}_${ledgerId}_${year}_${month}`;

// ---- in-memory store (source of truth once loaded) --------------------------
const store = new Map<string, boolean>(); // `${ledgerId}|${year}|${month}|${kind}`
let loaded = false;
let importDone = false;

const sk = (ledgerId: string, year: number, month: number, kind: LedgerMonthFlag) =>
  `${ledgerId}|${year}|${month}|${kind}`;

function notify() {
  try { window.dispatchEvent(new CustomEvent(LEDGER_FLAGS_CHANGED)); } catch { /* ignore */ }
}

export function getFlag(kind: LedgerMonthFlag, ledgerId: string, year: number, month: number): boolean {
  if (loaded) return store.get(sk(ledgerId, year, month, kind)) === true;
  // before the cloud store has loaded, fall back to this device's cache
  if (typeof localStorage === 'undefined') return false;
  return localStorage.getItem(flagKey(kind, ledgerId, year, month)) === '1';
}

export function setFlag(kind: LedgerMonthFlag, ledgerId: string, year: number, month: number, value: boolean) {
  store.set(sk(ledgerId, year, month, kind), value);
  try {
    const k = flagKey(kind, ledgerId, year, month);
    if (value) localStorage.setItem(k, '1');
    else localStorage.removeItem(k);
    notify();
  } catch { /* ignore */ }
  void push(kind, ledgerId, year, month, value);
}

async function push(kind: LedgerMonthFlag, ledgerId: string, year: number, month: number, value: boolean) {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) return;
    await supabase.from('ledger_month_flags' as any).upsert(
      { user_id: userId, ledger_id: ledgerId, year, month, flag: kind, value },
      { onConflict: 'user_id,ledger_id,year,month,flag' },
    );
  } catch { /* offline — cache keeps it locally until next sync */ }
}

export function getFlaggedIds(
  kind: LedgerMonthFlag,
  ledgerIds: string[],
  year: number,
  month: number,
): Set<string> {
  const out = new Set<string>();
  for (const id of ledgerIds) if (getFlag(kind, id, year, month)) out.add(id);
  return out;
}

// ---- cloud sync -------------------------------------------------------------

interface FlagRow { ledger_id: string; year: number; month: number; flag: LedgerMonthFlag; value: boolean }

function applyRows(rows: FlagRow[]) {
  for (const r of rows) store.set(sk(r.ledger_id, r.year, r.month, r.flag), !!r.value);
}

/** Reads this device's cached flags (legacy key format) into the store. */
function readCacheIntoStore() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const m = key.match(/^ledger_(settled|hidden|removed)_(.+?)_(\d{4})_(\d{1,2})$/);
      if (m && localStorage.getItem(key) === '1') {
        store.set(sk(m[2], Number(m[3]), Number(m[4]), m[1] as LedgerMonthFlag), true);
      }
    }
  } catch { /* ignore */ }
}

/** Collects this device's cached flags as cloud rows (one-time import). */
function collectLegacyFlags(): FlagRow[] {
  const rows: FlagRow[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const m = key.match(/^ledger_(settled|hidden|removed)_(.+?)_(\d{4})_(\d{1,2})$/);
      if (m && localStorage.getItem(key) === '1') {
        rows.push({ ledger_id: m[2], year: Number(m[3]), month: Number(m[4]), flag: m[1] as LedgerMonthFlag, value: true });
      }
    }
  } catch { /* ignore */ }
  return rows;
}

/**
 * Loads the user's flags from the cloud into the in-memory store.
 * On the very first load, if the cloud has no rows yet, this device's cached
 * flags are imported so nothing the user already settled is lost.
 */
export async function loadLedgerFlags(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) return;

    if (!loaded) readCacheIntoStore();
    const { data: rows, error } = await supabase
      .from('ledger_month_flags' as any)
      .select('ledger_id, year, month, flag, value')
      .eq('user_id', userId);

    if (error) { loaded = true; notify(); return; }

    const dbRows = ((rows || []) as unknown) as FlagRow[];
    if (!importDone) {
      importDone = true;
      if (dbRows.length === 0) {
        const legacy = collectLegacyFlags();
        if (legacy.length > 0) {
          applyRows(legacy);
          void supabase.from('ledger_month_flags' as any).upsert(
            legacy.map(r => ({ user_id: userId, ...r })),
            { onConflict: 'user_id,ledger_id,year,month,flag' },
          );
          loaded = true;
          notify();
          return;
        }
      }
    }

    store.clear();
    applyRows(dbRows);
    loaded = true;
    notify();
  } catch {
    loaded = true;
    notify();
  }
}

export function resetLedgerFlagsCache() {
  store.clear();
  loaded = false;
  importDone = false;
}

/** Test-only helper to inspect the loaded state. */
export function isLedgerFlagsLoaded() {
  return loaded;
}
