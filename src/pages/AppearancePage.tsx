import DetailPageShell from '@/components/DetailPageShell';
import { useAppearance, PALETTES, type PaletteName } from '@/contexts/AppearanceContext';
import { Switch } from '@/components/ui/switch';
import { Moon, Sun, Check } from 'lucide-react';

export default function AppearancePage() {
  const { theme, toggleTheme, palette, setPalette } = useAppearance();

  return (
    <DetailPageShell title="Appearance" closeTo="/menu">
      <div className="space-y-5">
        {/* Mode */}
        <div className="rounded-2xl bg-card border border-border/40 p-4 flex items-center gap-3">
          {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">Dark Mode</p>
            <p className="text-[11px] text-muted-foreground">Applies to every page instantly</p>
          </div>
          <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} />
        </div>

        {/* Palette */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2 px-1">Color Palette</p>
          <div className="grid grid-cols-2 gap-2.5">
            {(Object.keys(PALETTES) as PaletteName[]).map(name => {
              const p = PALETTES[name];
              const active = palette === name;
              return (
                <button
                  key={name}
                  onClick={() => setPalette(name)}
                  className={`rounded-2xl border p-3 text-left active:scale-95 transition relative overflow-hidden ${active ? 'border-primary ring-2 ring-primary/40 bg-primary/5' : 'border-border/50 bg-card'}`}
                >
                  <div
                    className="h-12 rounded-xl mb-2"
                    style={{ background: `linear-gradient(135deg, hsl(${p.gradA}), hsl(${p.gradB}), hsl(${p.gradC}))` }}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">{p.label}</span>
                    {active && <Check className="w-4 h-4 text-primary" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground text-center pt-2">
          Your choice is saved on this device and applied across all 5 pages.
        </p>
      </div>
    </DetailPageShell>
  );
}
