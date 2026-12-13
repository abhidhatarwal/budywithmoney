import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Apple, Smartphone, Copy, Check, Share2, Download, Sparkles, ChevronRight, Monitor } from 'lucide-react';
import { toast } from 'sonner';

type Platform = 'ios' | 'android' | 'desktop';

function detectPlatform(): Platform {
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Mac/.test(ua) && 'ontouchend' in document);
  if (isIOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

const SHARE_BASE = typeof window !== 'undefined' ? `${window.location.origin}/share-receive` : '/share-receive';

function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="w-6 h-6 shrink-0 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 text-white text-[11px] font-bold flex items-center justify-center shadow">
        {n}
      </div>
      <div className="flex-1 min-w-0 pb-1">
        <p className="text-sm font-semibold leading-snug">{title}</p>
        {children && <div className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

export default function ShareSetup() {
  const nav = useNavigate();
  const [platform, setPlatform] = useState<Platform>('desktop');
  const [copied, setCopied] = useState<string | null>(null);
  const [installEvt, setInstallEvt] = useState<any>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform());
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
    const onPrompt = (e: any) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const shortcutUrl = useMemo(() => `${SHARE_BASE}?text=`, []);

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      toast.success('Copied');
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error('Copy failed — select and copy manually');
    }
  };

  const install = async () => {
    if (!installEvt) return toast.info('Use your browser menu → “Install app”');
    installEvt.prompt();
    const res = await installEvt.userChoice;
    if (res?.outcome === 'accepted') { setInstalled(true); toast.success('Installed!'); }
    setInstallEvt(null);
  };

  const tabs: { key: Platform; label: string; icon: any }[] = [
    { key: 'ios', label: 'iPhone', icon: Apple },
    { key: 'android', label: 'Android', icon: Smartphone },
    { key: 'desktop', label: 'Desktop', icon: Monitor },
  ];

  return (
    <DetailPageShell title="Set up Sharing" closeTo="/transactions">
      <Card className="border-0 shadow-md rounded-3xl overflow-hidden">
        <CardContent className="p-4 bg-gradient-to-br from-violet-500/15 via-fuchsia-500/10 to-purple-500/15">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow">
              <Share2 className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold">Share any payment into Buddy</p>
              <p className="text-[11px] text-muted-foreground">Bank SMS, UPI receipts, order confirmations — AI turns them into unsettled transactions.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-3 gap-2">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setPlatform(t.key)}
            className={`h-10 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 ${
              platform === t.key
                ? 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow'
                : 'bg-muted/60 text-muted-foreground'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {platform === 'ios' && (
        <Card className="border-0 shadow-md rounded-3xl">
          <CardContent className="p-4 space-y-3">
            <p className="text-xs font-bold flex items-center gap-1.5"><Apple className="w-3.5 h-3.5" /> iPhone &amp; iPad</p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              iOS doesn’t let web apps join the share sheet directly. A one-time Apple <b>Shortcut</b> fixes that — after setup,
              “Buddy with Money” appears in the share sheet of every app.
            </p>
            <div className="space-y-2.5 pt-1">
              <Step n={1} title="Add Buddy to your Home Screen">
                Safari → Share button → <b>Add to Home Screen</b>.
              </Step>
              <Step n={2} title="Open the Shortcuts app → new shortcut">
                Tap <b>+</b>, then the info (ⓘ) icon → enable <b>Show in Share Sheet</b>, accept <b>Text</b> and <b>URLs</b>.
              </Step>
              <Step n={3} title="Add action: “URL Encode” (Text)">
                Set input to <b>Shortcut Input</b> so the shared text is encoded safely.
              </Step>
              <Step n={4} title="Add action: “Open URLs”">
                Use this URL with the encoded text appended:
              </Step>
            </div>
            <div className="rounded-2xl bg-muted/60 p-3 flex items-center gap-2">
              <code className="text-[10px] flex-1 break-all leading-relaxed">{shortcutUrl}<span className="opacity-60">[URL Encoded Text]</span></code>
              <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 rounded-xl" onClick={() => copy(shortcutUrl, 'ios')}>
                {copied === 'ios' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
            <div className="space-y-2.5">
              <Step n={5} title="Name it “Buddy with Money” and save">
                Now share any payment SMS or receipt → pick the shortcut → it lands in your Unsettled Inbox.
              </Step>
            </div>
            <p className="text-[10px] text-muted-foreground">
              No Shortcuts app? Just copy the text and use <b>Paste &amp; Parse</b> below — it works everywhere.
            </p>
          </CardContent>
        </Card>
      )}

      {platform === 'android' && (
        <Card className="border-0 shadow-md rounded-3xl">
          <CardContent className="p-4 space-y-3">
            <p className="text-xs font-bold flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5" /> Android (Chrome)</p>
            <div className="space-y-2.5">
              <Step n={1} title="Open the published app in Chrome">
                Preview links and in-app browsers can’t register a share target.
              </Step>
              <Step n={2} title="Install the app">
                Chrome menu → <b>Install app</b> / <b>Add to Home screen</b>.
              </Step>
              <Step n={3} title="Share from any app">
                In your bank / UPI app tap <b>Share</b> → pick <b>Buddy with Money</b>. AI parses it instantly.
              </Step>
            </div>
            {!installed && (
              <Button onClick={install} className="w-full h-11 rounded-2xl gap-1.5 bg-gradient-to-br from-violet-500 to-purple-600 text-white">
                <Download className="w-4 h-4" /> Install app now
              </Button>
            )}
            {installed && <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1"><Check className="w-3.5 h-3.5" /> App installed — share sheet is ready</p>}
          </CardContent>
        </Card>
      )}

      {platform === 'desktop' && (
        <Card className="border-0 shadow-md rounded-3xl">
          <CardContent className="p-4 space-y-3">
            <p className="text-xs font-bold flex items-center gap-1.5"><Monitor className="w-3.5 h-3.5" /> Desktop</p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Desktop browsers have no share sheet. Copy the bank mail / statement text and use <b>Paste &amp; Parse</b> — the same AI
              pipeline files it into your Unsettled Inbox.
            </p>
            <div className="rounded-2xl bg-muted/60 p-3 flex items-center gap-2">
              <code className="text-[10px] flex-1 break-all">{SHARE_BASE}?text=YOUR+TEXT</code>
              <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 rounded-xl" onClick={() => copy(`${SHARE_BASE}?text=`, 'desk')}>
                {copied === 'desk' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <button onClick={() => nav('/share-receive')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-violet-500/15 to-purple-500/15 active:scale-[0.98] transition flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold">Paste &amp; Parse now</p>
          <p className="text-[11px] text-muted-foreground">Works on every device, no setup needed</p>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
      </button>
    </DetailPageShell>
  );
}
