import { supabase } from '@/integrations/supabase/client';
import { normalizePageSettings, type PageSettings } from '@/lib/pageSettings';

export interface CloudPrefsPayload {
  investmentPrefs?: unknown;
  currentValue?: unknown;
  betaFeatures?: unknown;
  customSavingsTypes?: string[];
  dashboardNav?: boolean;
  appIcon?: 'light' | 'dark';
}

export const CLOUD_PREFS_EVENT = 'ledgrly:cloud-prefs';

let latestUserId: string | null = null;
let latestPageSettings: PageSettings | null = null;
let latestPrefs: CloudPrefsPayload = {};
let writeQueue: Promise<void> = Promise.resolve();

export function getCachedCloudPrefs(): CloudPrefsPayload {
  return latestPrefs;
}

export function hydrateCloudPrefsFromSettingsRow(userId: string, rawEnabledPages: unknown) {
  latestUserId = userId;
  latestPageSettings = normalizePageSettings(rawEnabledPages);
  if (rawEnabledPages && typeof rawEnabledPages === 'object' && !Array.isArray(rawEnabledPages)) {
    const prefs = (rawEnabledPages as Record<string, unknown>)._prefs;
    if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
      latestPrefs = { ...(prefs as CloudPrefsPayload) };
    } else {
      latestPrefs = {};
    }
  } else {
    latestPrefs = {};
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CLOUD_PREFS_EVENT, { detail: { userId, prefs: latestPrefs } }));
  }
}

export function setCachedPageSettings(settings: PageSettings) {
  latestPageSettings = settings;
}

export function clearCloudPrefsCache() {
  latestUserId = null;
  latestPageSettings = null;
  latestPrefs = {};
}

export function mergePrefsIntoSettingsPayload(
  settings: PageSettings,
  prefPatch?: Partial<CloudPrefsPayload>,
): Record<string, unknown> {
  if (prefPatch) {
    latestPrefs = { ...latestPrefs, ...prefPatch };
  }
  return {
    ...settings,
    ...(Object.keys(latestPrefs).length > 0 ? { _prefs: latestPrefs } : {}),
  };
}

export function patchCloudPref<K extends keyof CloudPrefsPayload>(
  userId: string | undefined,
  key: K,
  value: CloudPrefsPayload[K],
) {
  if (!userId || latestUserId !== userId) return;
  latestPrefs = { ...latestPrefs, [key]: value };
  const payload = mergePrefsIntoSettingsPayload(latestPageSettings ?? normalizePageSettings(null));

  writeQueue = writeQueue
    .then(async () => {
      await supabase
        .from('user_page_settings')
        .upsert(
          {
            user_id: userId,
            enabled_pages: payload as never,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' },
        );
    })
    .catch(() => {
      /* keep localStorage cache intact if offline */
    });
}
