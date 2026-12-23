import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark';
export type PaletteName = 'default' | 'ocean' | 'sunset' | 'forest' | 'candy' | 'noir' | 'rose';

export const PALETTES: Record<PaletteName, { label: string; primary: string; accent: string; gradA: string; gradB: string; gradC: string; swatches: string[] }> = {
  default: { label: 'Ledgrly Emerald', primary: '160 84% 39%', accent: '158 64% 52%', gradA: '163 88% 20%', gradB: '160 84% 39%', gradC: '158 64% 52%', swatches: ['#065F46', '#10B981', '#34D399'] },
  ocean:   { label: 'Ocean',          primary: '199 89% 48%', accent: '180 60% 50%', gradA: '199 89% 48%', gradB: '210 80% 55%', gradC: '180 60% 50%', swatches: ['#0ea5e9', '#3b82f6', '#14b8a6'] },
  sunset:  { label: 'Sunset',         primary: '14 91% 60%',  accent: '38 92% 50%',  gradA: '14 91% 60%',  gradB: '0 80% 60%',   gradC: '38 92% 50%',  swatches: ['#f97316', '#ef4444', '#f59e0b'] },
  forest:  { label: 'Deep Forest',    primary: '163 88% 20%', accent: '160 84% 39%', gradA: '163 88% 20%', gradB: '160 84% 39%', gradC: '158 64% 52%', swatches: ['#065F46', '#10B981', '#34D399'] },
  candy:   { label: 'Candy',          primary: '330 81% 60%', accent: '270 70% 65%', gradA: '330 81% 60%', gradB: '270 70% 65%', gradC: '199 89% 60%', swatches: ['#ec4899', '#a855f7', '#0ea5e9'] },
  noir:    { label: 'Noir Gold',      primary: '45 90% 50%',  accent: '0 0% 30%',    gradA: '45 90% 50%',  gradB: '0 0% 20%',    gradC: '45 60% 40%',  swatches: ['#eab308', '#525252', '#1f1f1f'] },
  rose:    { label: 'Rose',           primary: '350 89% 60%', accent: '24 95% 60%',  gradA: '350 89% 60%', gradB: '24 95% 60%',  gradC: '320 80% 65%', swatches: ['#f43f5e', '#fb923c', '#e879f9'] },
};

type State = { theme: ThemeMode; palette: PaletteName };

const store = {
  state: {
    theme: (typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark' ? 'dark' : 'light') as ThemeMode,
    palette: (typeof window !== 'undefined' && (localStorage.getItem('palette') as PaletteName)) || 'default',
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
