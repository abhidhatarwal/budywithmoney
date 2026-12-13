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

interface PageAccessContextValue {
  settings: PageSettings;
  loading: boolean;
  isEnabled: (key: PageKey) => boolean;
  setEnabled: (key: PageKey, value: boolean) => Promise<void>;
}

const PageAccessContext = createContext<PageAccessContextValue | null>(null);

export function PageAccessProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<PageSettings>({ ...DEFAULT_PAGE_SETTINGS });
  const [loading, setLoading] = useState(true);
  const settingsRef = useRef(settings);

  useEffect(() => {
    let active = true;
    const reset = { ...DEFAULT_PAGE_SETTINGS };
    settingsRef.current = reset;
    setSettings(reset);

    if (!user) {
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    const load = async () => {
      const { data, error } = await supabase
        .from('user_page_settings' as any)
        .select('enabled_pages')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setLoading(false);
        return;
      }

      const next = normalizePageSettings((data as any)?.enabled_pages);
      settingsRef.current = next;
      setSettings(next);
      setLoading(false);

      if (!data) {
        await supabase.from('user_page_settings' as any).upsert({
          user_id: user.id,
          enabled_pages: next,
        }, { onConflict: 'user_id' });
      }
    };

    void load();
    return () => { active = false; };
  }, [user?.id]);

  const setEnabled = useCallback(async (key: PageKey, value: boolean) => {
    if (!user) throw new Error('Please sign in');
    const previous = settingsRef.current;
    const next = { ...previous, [key]: value };
    settingsRef.current = next;
    setSettings(next);

    const { error } = await supabase.from('user_page_settings' as any).upsert({
      user_id: user.id,
      enabled_pages: next,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    if (error) {
      settingsRef.current = previous;
      setSettings(previous);
      throw error;
    }

    // Recalculate and refresh dependent queries across the whole app when a page is toggled.
    void queryClient.invalidateQueries();
  }, [user, queryClient]);

  const value = useMemo<PageAccessContextValue>(() => ({
    settings,
    loading,
    isEnabled: (key) => settings[key],
    setEnabled,
  }), [settings, loading, setEnabled]);

  return <PageAccessContext.Provider value={value}>{children}</PageAccessContext.Provider>;
}

export function usePageAccess() {
  const context = useContext(PageAccessContext);
  if (!context) throw new Error('usePageAccess must be used within PageAccessProvider');
  return context;
}
