import { useSyncExternalStore } from 'react';
import { CLOUD_PREFS_EVENT, patchCloudPref, type CloudPrefsPayload } from '@/lib/cloudPrefs';

export type ThemeMode = 'light' | 'dark';
export type AppIconMode = 'light' | 'dark';
export type PaletteName = 'default' | 'deep' | 'mint';

export const PALETTES: Record<PaletteName, { label: string; primary: string; accent: string; gradA: string; gradB: string; gradC: string; swatches: string[] }> = {
  default: { label: 'Ledgrly Emerald', primary: '160 84% 39%', accent: '158 64% 52%', gradA: '163 88% 20%', gradB: '160 84% 39%', gradC: '158 64% 52%', swatches: ['#065F46', '#10B981', '#34D399', '#F8FAFC'] },
  deep:    { label: 'Deep Forest',     primary: '163 88% 20%', accent: '160 84% 39%', gradA: '163 88% 20%', gradB: '160 84% 39%', gradC: '158 64% 52%', swatches: ['#065F46', '#10B981', '#34D399', '#F8FAFC'] },
  mint:    { label: 'Bright Mint',     primary: '158 64% 52%', accent: '160 84% 39%', gradA: '158 64% 52%', gradB: '160 84% 39%', gradC: '163 88% 20%', swatches: ['#34D399', '#10B981', '#065F46', '#F8FAFC'] },
};

function readPalette(): PaletteName {
  if (typeof window === 'undefined') return 'default';
  const stored = localStorage.getItem('palette') as PaletteName | null;
  return stored && stored in PALETTES ? stored : 'default';
}

function readAppIcon(): AppIconMode {
  if (typeof window === 'undefined') return 'light';
  return localStorage.getItem('appIcon') === 'dark' ? 'dark' : 'light';
}

type State = { theme: ThemeMode; palette: PaletteName; appIcon: AppIconMode };

let manifestBlobUrl: string | null = null;

function applyHeadIcons(appIcon: AppIconMode) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const origin = window.location.origin;
  const isDark = appIcon === 'dark';

  const appleHref = isDark ? '/apple-touch-icon-dark.png' : '/apple-touch-icon-light.png';
  let appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (!appleLink) {
    appleLink = document.createElement('link');
    appleLink.rel = 'apple-touch-icon';
    document.head.appendChild(appleLink);
  }
  appleLink.href = appleHref;

  // Update browser tab & bookmark icons so the chosen icon overrides OS theme media queries
  const favHref = isDark ? '/favicon-dark.png' : '/favicon-light.png';
  const pwa192 = isDark ? '/pwa-dark-192.png' : '/pwa-light-192.png';
  const pwa512 = isDark ? '/pwa-dark-512.png' : '/pwa-light-512.png';

  const existingIcons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]'));
  existingIcons.forEach(el => {
    el.removeAttribute('media');
    const sizes = el.getAttribute('sizes');
    if (sizes === '192x192') el.href = pwa192;
    else if (sizes === '512x512') el.href = pwa512;
    else el.href = favHref;
  });

  // Update manifest link via Blob URL so Android/Chrome/Desktop PWA install picks up the chosen icon
  const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (manifestLink && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const manifest = {
      name: 'Ledgrly',
      short_name: 'Ledgrly',
      description: 'Ledgrly — Personal budgeting, savings, ledgers, investments, and expense tracking with real-time calculations',
      theme_color: isDark ? '#0F172A' : '#065F46',
      background_color: isDark ? '#0B0F17' : '#F8FAFC',
      display: 'standalone',
      orientation: 'portrait',
      scope: `${origin}/`,
      start_url: `${origin}/`,
      id: '/',
      icons: [
        { src: `${origin}${pwa192}`, sizes: '192x192', type: 'image/png' },
        { src: `${origin}${pwa512}`, sizes: '512x512', type: 'image/png' },
        { src: `${origin}${pwa512}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    };
    const nextUrl = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
    if (manifestBlobUrl) URL.revokeObjectURL(manifestBlobUrl);
    manifestBlobUrl = nextUrl;
    manifestLink.href = nextUrl;
  }
}

const store = {
  state: {
    theme: (typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark' ? 'dark' : 'light') as ThemeMode,
    palette: readPalette(),
    appIcon: readAppIcon(),
  } as State,
  subs: new Set<() => void>(),
  get() { return this.state; },
  subscribe(fn: () => void) { this.subs.add(fn); return () => this.subs.delete(fn); },
  set(next: Partial<State>) {
    this.state = { ...this.state, ...next };
    if (next.theme) localStorage.setItem('theme', next.theme);
    if (next.palette) localStorage.setItem('palette', next.palette);
    if (next.appIcon) localStorage.setItem('appIcon', next.appIcon);
    apply(this.state);
    this.subs.forEach(s => s());
  },
};

function apply(s: State) {
  const root = document.documentElement;
  if (s.theme === 'dark') root.classList.add('dark'); else root.classList.remove('dark');
  const p = PALETTES[s.palette] || PALETTES.default;
  root.style.setProperty('--primary', p.primary);
  root.style.setProperty('--accent', p.accent);
  root.style.setProperty('--ring', p.primary);
  root.style.setProperty('--grad-a', p.gradA);
  root.style.setProperty('--grad-b', p.gradB);
  root.style.setProperty('--grad-c', p.gradC);
  applyHeadIcons(s.appIcon);
}

if (typeof window !== 'undefined') {
  apply(store.state);
  window.addEventListener(CLOUD_PREFS_EVENT, (e: Event) => {
    const detail = (e as CustomEvent<{ prefs: CloudPrefsPayload }>).detail;
    const cloudIcon = detail?.prefs?.appIcon;
    if ((cloudIcon === 'light' || cloudIcon === 'dark') && cloudIcon !== store.state.appIcon) {
      store.set({ appIcon: cloudIcon });
    }
  });
}

const subscribe = (cb: () => void) => store.subscribe(cb);
const getSnapshot = (): State => store.get();

export function useAppearance() {
  const state = useSyncExternalStore<State>(subscribe, getSnapshot, getSnapshot);
  return {
    theme: state.theme,
    palette: state.palette,
    appIcon: state.appIcon,
    setTheme: (t: ThemeMode) => store.set({ theme: t }),
    toggleTheme: () => store.set({ theme: state.theme === 'dark' ? 'light' : 'dark' }),
    setPalette: (p: PaletteName) => store.set({ palette: p }),
    setAppIcon: (icon: AppIconMode, userId?: string) => {
      store.set({ appIcon: icon });
      if (userId) patchCloudPref(userId, 'appIcon', icon);
    },
  };
}
