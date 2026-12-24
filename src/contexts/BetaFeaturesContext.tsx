import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { CLOUD_PREFS_EVENT, getCachedCloudPrefs, patchCloudPref, type CloudPrefsPayload } from '@/lib/cloudPrefs';

export type FeatureKey =
  | 'floatingCalculator'
  | 'calculators'
  | 'bigSpendings'
  | 'portfolio'
  | 'splitRecords'
  | 'trips'
  | 'unsettledInbox'
  | 'pasteParse'
  | 'shareSetup'
  | 'scanReceipt'
  | 'friends'
  | 'friendsActivity';

export const FEATURE_DEFS: { key: FeatureKey; label: string; desc: string; where: string }[] = [
  { key: 'floatingCalculator', label: 'Floating Calculator', desc: 'Quick calculator button on every screen', where: 'Global' },
  { key: 'calculators', label: 'Calculators', desc: 'SIP, SWP, Lump Sum, Tax and Loan calculators', where: 'Savings' },
  { key: 'bigSpendings', label: 'Big Spendings', desc: 'Track large one-off expenses with charts', where: 'Savings' },
  { key: 'portfolio', label: 'Portfolio', desc: 'All-time savings & investment breakdown', where: 'Savings' },
  { key: 'splitRecords', label: 'Split Records', desc: 'Track who owes whom', where: 'Transactions' },
  { key: 'trips', label: 'Trips', desc: 'Group trip ledger with settlements', where: 'Transactions' },
  { key: 'unsettledInbox', label: 'Unsettled Inbox', desc: 'Shared transactions awaiting a category', where: 'Transactions' },
  { key: 'pasteParse', label: 'Paste & Parse', desc: 'AI parses pasted bank / UPI text', where: 'Transactions' },
  { key: 'shareSetup', label: 'Set up Sharing', desc: 'iPhone Shortcut & Android share sheet guide', where: 'Beta page' },
  { key: 'scanReceipt', label: 'Scan Receipt', desc: 'AI receipt scanning', where: 'Transactions' },
  { key: 'friends', label: 'Friends', desc: 'Friend list, requests and badge sharing', where: 'Menu' },
  { key: 'friendsActivity', label: 'Friends Activity', desc: 'Activity feed from your friends', where: 'Friends' },
];

const DEFAULTS = FEATURE_DEFS.reduce((acc, f) => {
  acc[f.key] = f.key === 'shareSetup' ? false : true;
  return acc;
}, {} as Record<FeatureKey, boolean>);

const STORAGE_KEY = 'bwm_beta_features';

type Ctx = {
  features: Record<FeatureKey, boolean>;
  setFeature: (k: FeatureKey, v: boolean) => void;
  resetFeatures: () => void;
};

const BetaFeaturesContext = createContext<Ctx>({ features: DEFAULTS, setFeature: () => {}, resetFeatures: () => {} });

function load(): Record<FeatureKey, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function BetaFeaturesProvider({ children }: { children: React.ReactNode }) {
  const user = useOptionalAuth()?.user ?? null;
  const [features, setFeatures] = useState<Record<FeatureKey, boolean>>(() => load());

  useEffect(() => {
    const cloud = getCachedCloudPrefs().betaFeatures;
    if (cloud && typeof cloud === 'object' && !Array.isArray(cloud)) {
      setFeatures({ ...DEFAULTS, ...(cloud as Partial<Record<FeatureKey, boolean>>) });
    }
  }, [user?.id]);

  useEffect(() => {
    const onCloud = (e: Event) => {
      const detail = (e as CustomEvent<{ userId: string; prefs: CloudPrefsPayload }>).detail;
      if (detail?.userId === user?.id && detail.prefs.betaFeatures && typeof detail.prefs.betaFeatures === 'object') {
        setFeatures({ ...DEFAULTS, ...(detail.prefs.betaFeatures as Partial<Record<FeatureKey, boolean>>) });
      }
    };
    window.addEventListener(CLOUD_PREFS_EVENT, onCloud);
    return () => window.removeEventListener(CLOUD_PREFS_EVENT, onCloud);
  }, [user?.id]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(features)); } catch { /* ignore */ }
  }, [features]);

  const setFeature = useCallback((k: FeatureKey, v: boolean) => {
    setFeatures(prev => {
      const next = { ...prev, [k]: v };
      patchCloudPref(user?.id, 'betaFeatures', next);
      return next;
    });
  }, [user?.id]);

  const resetFeatures = useCallback(() => {
    const next = { ...DEFAULTS };
    patchCloudPref(user?.id, 'betaFeatures', next);
    setFeatures(next);
  }, [user?.id]);

  const value = useMemo(() => ({ features, setFeature, resetFeatures }), [features, setFeature, resetFeatures]);
  return <BetaFeaturesContext.Provider value={value}>{children}</BetaFeaturesContext.Provider>;
}

export function useBetaFeatures() {
  return useContext(BetaFeaturesContext);
}

export function useFeature(key: FeatureKey) {
  return useContext(BetaFeaturesContext).features[key];
}
