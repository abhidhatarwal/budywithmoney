import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark';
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

type State = { theme: ThemeMode; palette: PaletteName };

const store = {
  state: {
    theme: (typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark' ? 'dark' : 'light') as ThemeMode,
    palette: readPalette(),
  } as State,
  subs: new Set<() => void>(),
  get() { return this.state; },
  subscribe(fn: () => void) { this.subs.add(fn); return () => this.subs.delete(fn); },
  set(next: Partial<State>) {
    this.state = { ...this.state, ...next };
    if (next.theme) localStorage.setItem('theme', next.theme);
    if (next.palette) localStorage.setItem('palette', next.palette);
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
}

if (typeof window !== 'undefined') apply(store.state);

const subscribe = (cb: () => void) => store.subscribe(cb);
const getSnapshot = (): State => store.get();

export function useAppearance() {
  const state = useSyncExternalStore<State>(subscribe, getSnapshot, getSnapshot);
  return {
    theme: state.theme,
    palette: state.palette,
    setTheme: (t: ThemeMode) => store.set({ theme: t }),
    toggleTheme: () => store.set({ theme: state.theme === 'dark' ? 'light' : 'dark' }),
    setPalette: (p: PaletteName) => store.set({ palette: p }),
  };
}
