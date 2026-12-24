import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { CLOUD_PREFS_EVENT, getCachedCloudPrefs, patchCloudPref, type CloudPrefsPayload } from '@/lib/cloudPrefs';
import {
  EMPTY_INVESTMENT_PREFS,
  filterTrendSavings,
  filterVisibleSavings,
  isCategoryHidden,
  isCategoryInTrend,
  normalizeInvestmentPrefs,
  setCategoryHidden,
  setCategoryInTrend,
  type InvestmentPrefsState,
} from '@/lib/investmentPrefs';

interface InvestmentPrefsCtx {
  prefs: InvestmentPrefsState;
  isHidden: (category: string) => boolean;
  isInTrend: (category: string) => boolean;
  setHidden: (category: string, hidden: boolean) => void;
  setInTrend: (category: string, include: boolean) => void;
  filterVisible: <T extends { type: string }>(rows: T[] | undefined) => T[];
  filterTrend: <T extends { type: string }>(rows: T[] | undefined) => T[];
}

const Ctx = createContext<InvestmentPrefsCtx | null>(null);
const KEY_PREFIX = 'bwm_investment_prefs_';

function readPrefs(userId?: string): InvestmentPrefsState {
  try {
    const raw = localStorage.getItem(`${KEY_PREFIX}${userId || 'anon'}`);
    return raw ? normalizeInvestmentPrefs(JSON.parse(raw)) : { ...EMPTY_INVESTMENT_PREFS };
  } catch {
    return { ...EMPTY_INVESTMENT_PREFS };
  }
}

export function InvestmentPrefsProvider({ children }: { children: ReactNode }) {
  const user = useOptionalAuth()?.user ?? null;
  const storageKey = `${KEY_PREFIX}${user?.id || 'anon'}`;
  const [prefs, setPrefs] = useState<InvestmentPrefsState>(() => readPrefs(user?.id));

  useEffect(() => {
    const cloud = getCachedCloudPrefs().investmentPrefs;
    setPrefs(cloud ? normalizeInvestmentPrefs(cloud) : readPrefs(user?.id));
  }, [user?.id]);

  useEffect(() => {
    const onCloud = (e: Event) => {
      const detail = (e as CustomEvent<{ userId: string; prefs: CloudPrefsPayload }>).detail;
      if (detail?.userId === user?.id && detail.prefs.investmentPrefs !== undefined) {
        setPrefs(normalizeInvestmentPrefs(detail.prefs.investmentPrefs));
      }
    };
    window.addEventListener(CLOUD_PREFS_EVENT, onCloud);
    return () => window.removeEventListener(CLOUD_PREFS_EVENT, onCloud);
  }, [user?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }, [storageKey, prefs]);

  const isHidden = useCallback((category: string) => isCategoryHidden(prefs, category), [prefs]);
  const isInTrend = useCallback((category: string) => isCategoryInTrend(prefs, category), [prefs]);

  const setHidden = useCallback((category: string, hidden: boolean) => {
    setPrefs(prev => {
      const next = setCategoryHidden(prev, category, hidden);
      patchCloudPref(user?.id, 'investmentPrefs', next);
      return next;
    });
  }, [user?.id]);

  const setInTrend = useCallback((category: string, include: boolean) => {
    setPrefs(prev => {
      const next = setCategoryInTrend(prev, category, include);
      patchCloudPref(user?.id, 'investmentPrefs', next);
      return next;
    });
  }, [user?.id]);

  const filterVisible = useCallback(
    <T extends { type: string }>(rows: T[] | undefined) => filterVisibleSavings(rows, prefs),
    [prefs],
  );

  const filterTrend = useCallback(
    <T extends { type: string }>(rows: T[] | undefined) => filterTrendSavings(rows, prefs),
    [prefs],
  );

  const value = useMemo(
    () => ({ prefs, isHidden, isInTrend, setHidden, setInTrend, filterVisible, filterTrend }),
    [prefs, isHidden, isInTrend, setHidden, setInTrend, filterVisible, filterTrend],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInvestmentPrefs(): InvestmentPrefsCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useInvestmentPrefs must be used inside InvestmentPrefsProvider');
  return ctx;
}
