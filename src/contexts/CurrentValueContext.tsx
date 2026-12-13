import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * "Current Value" mode, per investment category: when a category is enabled,
 * its savings/investment totals are shown with estimated returns grown from
 * each entry's month/year at that category's return rate (compounded monthly).
 * Persisted per device. A legacy global { enabled, rate } (previous single
 * toggle) is honoured as the fallback for categories without an explicit
 * per-category setting, so existing users keep their state.
 */
export interface CatSetting { enabled: boolean; rate: number }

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

function readStored(): { cats: Record<string, CatSetting>; legacy: CatSetting } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const rate = Number(p.rate) > 0 ? Number(p.rate) : DEFAULT_RATE;
      const legacy: CatSetting = { enabled: !!p.enabled, rate };
      const cats: Record<string, CatSetting> = {};
      if (p.cats && typeof p.cats === 'object') {
        for (const [k, v] of Object.entries(p.cats as Record<string, unknown>)) {
          const s = v as CatSetting;
          if (s && typeof s === 'object') {
            cats[k] = { enabled: !!s.enabled, rate: Number(s.rate) > 0 ? Number(s.rate) : rate };
          }
        }
      }
      return { cats, legacy };
    }
  } catch { /* ignore */ }
  return { cats: {}, legacy: { enabled: false, rate: DEFAULT_RATE } };
}

export function CurrentValueProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState(readStored);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stored)); } catch { /* ignore */ }
  }, [stored]);

  const getCat = useCallback(
    (type: string): CatSetting => stored.cats[type] ?? stored.legacy,
    [stored],
  );

  const setCat = useCallback((type: string, s: CatSetting) => {
    setStored(prev => ({ ...prev, cats: { ...prev.cats, [type]: s } }));
  }, []);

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
