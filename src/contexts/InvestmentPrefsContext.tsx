import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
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
  const { user } = useAuth();
  const storageKey = `${KEY_PREFIX}${user?.id || 'anon'}`;
  const [prefs, setPrefs] = useState<InvestmentPrefsState>(() => readPrefs(user?.id));

  useEffect(() => {
    setPrefs(readPrefs(user?.id));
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
    setPrefs(prev => setCategoryHidden(prev, category, hidden));
  }, []);

  const setInTrend = useCallback((category: string, include: boolean) => {
    setPrefs(prev => setCategoryInTrend(prev, category, include));
  }, []);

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
