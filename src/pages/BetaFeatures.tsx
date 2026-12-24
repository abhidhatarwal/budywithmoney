import DetailPageShell from '@/components/DetailPageShell';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FEATURE_DEFS, useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { RotateCcw } from 'lucide-react';

export default function BetaFeaturesPage() {
  const { features, setFeature, resetFeatures } = useBetaFeatures();

  const groups = FEATURE_DEFS.reduce((acc, f) => {
    (acc[f.where] ||= []).push(f);
    return acc;
  }, {} as Record<string, typeof FEATURE_DEFS>);

  return (
    <DetailPageShell title="Beta Features" closeTo="/menu">
      {Object.entries(groups).map(([where, list]) => (
        <Card key={where} className="shadow-sm rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            <div className="px-4 py-2 bg-muted/40">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{where}</p>
            </div>
            <div className="divide-y divide-border/40">
              {list.map(f => (
                <div key={f.key} className="px-4 py-3 flex items-center gap-3">
                  <p className="flex-1 min-w-0 text-sm font-semibold">{f.label}</p>
                  <Switch checked={features[f.key]} onCheckedChange={v => setFeature(f.key, v)} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      <Button variant="outline" className="w-full h-10 rounded-xl gap-2" onClick={resetFeatures}>
        <RotateCcw className="w-4 h-4" /> Reset to defaults
      </Button>
    </DetailPageShell>
  );
}
