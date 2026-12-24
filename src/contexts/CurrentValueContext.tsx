import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { CLOUD_PREFS_EVENT, getCachedCloudPrefs, patchCloudPref, type CloudPrefsPayload } from '@/lib/cloudPrefs';

/**
 * "Current Value" mode, per investment category: when a category is enabled,
 * its savings/investment totals are shown with estimated returns grown from
 * each entry's month/year at that category's return rate (compounded monthly).
 * Synced to Supabase preferences and cached locally.
 */
export interface CatSetting { enabled: boolean; rate: number }
interface StoredCv { cats: Record<string, CatSetting>; legacy: CatSetting }

interface CurrentValueCtx {
  /** Setting for a category: explicit per-category value, else the legacy global. */
  getCat: (type: string) => CatSetting;
  setCat: (type: string, s: CatSetting) => void;
  isOn: (type: string) => boolean;
  isAnyOn: (types: string[]) => boolean;
  /** Grow `amount` saved in `fromMonth`/`fromYear` for `type`. Handles the
   *  enabled check and never grows withdrawals (negative amounts). */
  project: (amount: number, fromMonth: number, fromYear: number, type: string) => number;
}

const Ctx = createContext<CurrentValueCtx | null>(null);
const STORAGE_KEY = 'bwm_current_value';
const DEFAULT_RATE = 10;

function normalizeStored(rawObj: unknown): StoredCv {
  if (rawObj && typeof rawObj === 'object' && !Array.isArray(rawObj)) {
    const p = rawObj as { enabled?: unknown; rate?: unknown; cats?: unknown };
    const rate = Number(p.rate) > 0 ? Number(p.rate) : DEFAULT_RATE;
    const legacy: CatSetting = { enabled: !!p.enabled, rate };
    const cats: Record<string, CatSetting> = {};
    if (p.cats && typeof p.cats === 'object' && !Array.isArray(p.cats)) {
      for (const [k, v] of Object.entries(p.cats as Record<string, unknown>)) {
        const s = v as CatSetting;
        if (s && typeof s === 'object') {
          cats[k] = { enabled: !!s.enabled, rate: Number(s.rate) > 0 ? Number(s.rate) : rate };
        }
      }
    }
    return { cats, legacy };
  }
  return { cats: {}, legacy: { enabled: false, rate: DEFAULT_RATE } };
}

function readStored(): StoredCv {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeStored(JSON.parse(raw));
  } catch { /* ignore */ }
  return { cats: {}, legacy: { enabled: false, rate: DEFAULT_RATE } };
}

export function CurrentValueProvider({ children }: { children: ReactNode }) {
  const user = useOptionalAuth()?.user ?? null;
  const [stored, setStored] = useState<StoredCv>(readStored);

  useEffect(() => {
    const cloud = getCachedCloudPrefs().currentValue;
    if (cloud) setStored(normalizeStored(cloud));
  }, [user?.id]);

  useEffect(() => {
    const onCloud = (e: Event) => {
      const detail = (e as CustomEvent<{ userId: string; prefs: CloudPrefsPayload }>).detail;
      if (detail?.userId === user?.id && detail.prefs.currentValue !== undefined) {
        setStored(normalizeStored(detail.prefs.currentValue));
      }
    };
    window.addEventListener(CLOUD_PREFS_EVENT, onCloud);
    return () => window.removeEventListener(CLOUD_PREFS_EVENT, onCloud);
  }, [user?.id]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stored)); } catch { /* ignore */ }
  }, [stored]);

  const getCat = useCallback(
    (type: string): CatSetting => stored.cats[type] ?? stored.legacy,
    [stored],
  );

  const setCat = useCallback((type: string, s: CatSetting) => {
    setStored(prev => {
      const next = { ...prev, cats: { ...prev.cats, [type]: s } };
      patchCloudPref(user?.id, 'currentValue', next);
      return next;
    });
  }, [user?.id]);

  const project = useCallback((amount: number, fromMonth: number, fromYear: number, type: string) => {
    if (!isFinite(amount) || amount < 0) return amount;
    const cat = stored.cats[type] ?? stored.legacy;
    if (!cat.enabled) return amount;
    const now = new Date();
    const months = (now.getFullYear() - fromYear) * 12 + (now.getMonth() + 1 - fromMonth);
    if (months <= 0) return amount;
    return amount * Math.pow(1 + cat.rate / 100 / 12, months);
  }, [stored]);

  const isOn = useCallback((type: string) => (stored.cats[type] ?? stored.legacy).enabled, [stored]);
  const isAnyOn = useCallback(
    (types: string[]) => types.some(t => (stored.cats[t] ?? stored.legacy).enabled),
    [stored],
  );

  const value = useMemo(
    () => ({ getCat, setCat, isOn, isAnyOn, project }),
    [getCat, setCat, isOn, isAnyOn, project],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCurrentValue(): CurrentValueCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCurrentValue must be used inside CurrentValueProvider');
  return ctx;
}
