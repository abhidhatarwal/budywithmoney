import DetailPageShell from '@/components/DetailPageShell';
import { useAppearance, PALETTES, type PaletteName, type AppIconMode } from '@/contexts/AppearanceContext';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { iconDark, iconLight } from '@/components/BrandLogo';
import { Switch } from '@/components/ui/switch';
import { Moon, Sun, Check } from 'lucide-react';

const ICON_OPTIONS: { mode: AppIconMode; label: string; src: string }[] = [
  { mode: 'light', label: 'Light Icon', src: iconLight },
  { mode: 'dark', label: 'Dark Icon', src: iconDark },
];

export default function AppearancePage() {
  const user = useOptionalAuth()?.user ?? null;
  const { theme, toggleTheme, palette, setPalette, appIcon, setAppIcon } = useAppearance();

  return (
    <DetailPageShell title="Appearance" closeTo="/menu">
      <div className="space-y-5">
        {/* Mode */}
        <div className="rounded-2xl bg-card border border-border/40 p-4 flex items-center gap-3">
          {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">Dark Mode</p>
          </div>
          <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} />
        </div>

        {/* App Icon */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2 px-1">App Icon</p>
          <div className="grid grid-cols-2 gap-2.5">
            {ICON_OPTIONS.map(({ mode, label, src }) => {
              const active = appIcon === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAppIcon(mode, user?.id)}
                  className={`rounded-2xl border p-3 text-left active:scale-95 transition flex items-center gap-3 ${active ? 'border-primary ring-2 ring-primary/40 bg-primary/5' : 'border-border/50 bg-card'}`}
                >
                  <img src={src} alt={label} className="w-11 h-11 rounded-xl object-cover shadow-sm shrink-0" />
                  <span className="text-xs font-semibold text-foreground flex-1 truncate">{label}</span>
                  {active && <Check className="w-4 h-4 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>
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
      </div>
    </DetailPageShell>
  );
}
