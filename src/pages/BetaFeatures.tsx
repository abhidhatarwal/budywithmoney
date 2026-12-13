import { useNavigate } from 'react-router-dom';
import DetailPageShell from '@/components/DetailPageShell';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FEATURE_DEFS, useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { FlaskConical, RotateCcw, Share2, ChevronRight } from 'lucide-react';

export default function BetaFeaturesPage() {
  const nav = useNavigate();
  const { features, setFeature, resetFeatures } = useBetaFeatures();

  const groups = FEATURE_DEFS.reduce((acc, f) => {
    (acc[f.where] ||= []).push(f);
    return acc;
  }, {} as Record<string, typeof FEATURE_DEFS>);

  return (
    <DetailPageShell title="Beta Features" closeTo="/menu">
      <Card className="border-0 shadow-md rounded-3xl bg-gradient-to-br from-violet-500/15 via-fuchsia-500/15 to-pink-500/15">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow">
            <FlaskConical className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">Control what you see</p>
            <p className="text-[11px] text-muted-foreground">Turn any feature off and it disappears from the app everywhere.</p>
          </div>
        </CardContent>
      </Card>

      {Object.entries(groups).map(([where, list]) => (
        <Card key={where} className="border-0 shadow-sm rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            <div className="px-4 py-2 bg-muted/40">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{where}</p>
            </div>
            <div className="divide-y divide-border/40">
              {list.map(f => (
                <div key={f.key} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{f.label}</p>
                    <p className="text-[11px] text-muted-foreground">{f.desc}</p>
                  </div>
                  <Switch checked={features[f.key]} onCheckedChange={v => setFeature(f.key, v)} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      {features.shareSetup && (
        <button onClick={() => nav('/share-setup')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-cyan-500/15 to-blue-500/15 active:scale-[0.98] transition flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow">
            <Share2 className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">Set up Sharing</p>
            <p className="text-[11px] text-muted-foreground">iPhone Shortcut &amp; Android share sheet — one-time setup</p>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
      )}

      <Button variant="outline" className="w-full h-10 rounded-xl gap-2" onClick={resetFeatures}>
        <RotateCcw className="w-4 h-4" /> Reset to defaults
      </Button>
    </DetailPageShell>
  );
}
