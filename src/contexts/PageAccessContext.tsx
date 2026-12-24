import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  DEFAULT_PAGE_SETTINGS,
  normalizePageSettings,
  type PageKey,
  type PageSettings,
} from '@/lib/pageSettings';
import {
  clearCloudPrefsCache,
  getCachedCloudPrefs,
  hydrateCloudPrefsFromSettingsRow,
  mergePrefsIntoSettingsPayload,
  setCachedPageSettings,
} from '@/lib/cloudPrefs';

interface PageAccessContextValue {
  settings: PageSettings;
  showDashboardTab: boolean;
  loading: boolean;
  isEnabled: (key: PageKey) => boolean;
  setEnabled: (key: PageKey, value: boolean) => Promise<void>;
  setShowDashboardTab: (value: boolean) => Promise<void>;
}

const DASHBOARD_NAV_KEY = 'ledgrly_dashboard_nav_';
function readLocalDashboardNav(userId?: string): boolean {
  try {
    return localStorage.getItem(`${DASHBOARD_NAV_KEY}${userId || 'anon'}`) === 'true';
  } catch {
    return false;
  }
}

const PageAccessContext = createContext<PageAccessContextValue | null>(null);

export function PageAccessProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<PageSettings>({ ...DEFAULT_PAGE_SETTINGS });
  const [showDashboardTab, setShowDashboardTabState] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const settingsRef = useRef(settings);
  const dashboardTabRef = useRef(showDashboardTab);

  useEffect(() => {
    let active = true;
    const reset = { ...DEFAULT_PAGE_SETTINGS };
    settingsRef.current = reset;
    setSettings(reset);
    dashboardTabRef.current = false;
    setShowDashboardTabState(false);

    if (!user) {
      clearCloudPrefsCache();
      setLoading(false);
      return () => { active = false; };
    }

    const localNav = readLocalDashboardNav(user.id);
    dashboardTabRef.current = localNav;
    setShowDashboardTabState(localNav);

    setLoading(true);
    const load = async () => {
      const { data, error } = await supabase
        .from('user_page_settings')
        .select('enabled_pages')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setLoading(false);
        return;
      }

      const rawPages = data?.enabled_pages;
      const next = normalizePageSettings(rawPages);
      settingsRef.current = next;
      setSettings(next);
      hydrateCloudPrefsFromSettingsRow(user.id, rawPages);
      const cloudNav = getCachedCloudPrefs().dashboardNav;
      const resolvedNav = typeof cloudNav === 'boolean' ? cloudNav : localNav;
      dashboardTabRef.current = resolvedNav;
      setShowDashboardTabState(resolvedNav);
      try { localStorage.setItem(`${DASHBOARD_NAV_KEY}${user.id}`, String(resolvedNav)); } catch { /* ignore */ }
      setLoading(false);

      if (!data) {
        await supabase.from('user_page_settings').upsert({
          user_id: user.id,
          enabled_pages: mergePrefsIntoSettingsPayload(next) as never,
        }, { onConflict: 'user_id' });
      }
    };

    void load();
    return () => { active = false; };
  }, [user]);

  const setEnabled = useCallback(async (key: PageKey, value: boolean) => {
    if (!user) throw new Error('Please sign in');
    const previous = settingsRef.current;
    const next = { ...previous, [key]: value };
    settingsRef.current = next;
    setCachedPageSettings(next);
    setSettings(next);

    const { error } = await supabase.from('user_page_settings').upsert({
      user_id: user.id,
      enabled_pages: mergePrefsIntoSettingsPayload(next) as never,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    if (error) {
      settingsRef.current = previous;
      setCachedPageSettings(previous);
      setSettings(previous);
      throw error;
    }

    // Recalculate and refresh dependent queries across the whole app when a page is toggled.
    void queryClient.invalidateQueries();
  }, [user, queryClient]);

  const setShowDashboardTab = useCallback(async (value: boolean) => {
    if (!user) throw new Error('Please sign in');
    const previous = dashboardTabRef.current;
    dashboardTabRef.current = value;
    setShowDashboardTabState(value);
    try { localStorage.setItem(`${DASHBOARD_NAV_KEY}${user.id}`, String(value)); } catch { /* ignore */ }

    const { error } = await supabase.from('user_page_settings').upsert({
      user_id: user.id,
      enabled_pages: mergePrefsIntoSettingsPayload(settingsRef.current, { dashboardNav: value }) as never,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    if (error) {
      dashboardTabRef.current = previous;
      setShowDashboardTabState(previous);
      try { localStorage.setItem(`${DASHBOARD_NAV_KEY}${user.id}`, String(previous)); } catch { /* ignore */ }
      throw error;
    }
  }, [user]);

  const value = useMemo<PageAccessContextValue>(() => ({
    settings,
    showDashboardTab,
    loading,
    isEnabled: (key: PageKey) => settings[key],
    setEnabled,
    setShowDashboardTab,
  }), [settings, showDashboardTab, loading, setEnabled, setShowDashboardTab]);

  return <PageAccessContext.Provider value={value}>{children}</PageAccessContext.Provider>;
}

export function usePageAccess() {
  const ctx = useContext(PageAccessContext);
  if (!ctx) throw new Error('usePageAccess must be used inside PageAccessProvider');
  return ctx;
}
