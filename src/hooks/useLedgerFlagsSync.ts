import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { loadLedgerFlags, resetLedgerFlagsCache, LEDGER_FLAGS_CHANGED } from '@/lib/ledgerMonthFlags';

/**
 * Keeps the ledger month flags (settled / hidden) synced from the cloud.
 * Loads on sign-in and on every window focus; the state bump re-renders the
 * tree so synchronous getFlag() readers pick up freshly synced values.
 */
export function useLedgerFlagsSync() {
  const { user } = useAuth();
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!user) {
      resetLedgerFlagsCache();
      return;
    }
    resetLedgerFlagsCache();
    void loadLedgerFlags();

    const bump = () => setTick(t => t + 1);
    const refetch = () => { void loadLedgerFlags(); };
    window.addEventListener(LEDGER_FLAGS_CHANGED, bump);
    window.addEventListener('focus', refetch);
    document.addEventListener('visibilitychange', refetch);
    return () => {
      window.removeEventListener(LEDGER_FLAGS_CHANGED, bump);
      window.removeEventListener('focus', refetch);
      document.removeEventListener('visibilitychange', refetch);
    };
  }, [user?.id]);

  return null;
}
