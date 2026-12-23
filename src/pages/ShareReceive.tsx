import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Sparkles, Inbox, ClipboardPaste, HelpCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';

export default function ShareReceive() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const initial = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n');
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const autoRan = useRef(false);

  const save = async (value?: string) => {
    const payload = (value ?? text).trim();
    if (!user) return nav('/auth');
    if (!payload) return toast.error('Nothing to save');
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('parse-share', { body: { text: payload } });
      if (error) throw error;
      const p: any = data || {};
      const { error: insErr } = await supabase.from('transactions').insert({
        user_id: user.id,
        category_name: p.category || 'Other',
        amount: Number(p.amount) || 0,
        date: p.date || new Date().toISOString().slice(0, 10),
        payment_method: p.payment_method || null,
        notes: p.notes || payload.slice(0, 200),
        is_unsettled: true,
        raw_share_text: payload,
      });
      if (insErr) throw insErr;
      toast.success('Added to Unsettled Inbox');
      nav('/transactions/inbox', { replace: true });
    } catch (e: any) {
      toast.error(e.message || 'Failed to parse');
    } finally {
      setBusy(false);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) return toast.info('Clipboard is empty');
      setText(clip);
      toast.success('Pasted from clipboard');
    } catch {
      toast.error('Clipboard blocked — paste manually with a long press');
    }
  };

  useEffect(() => {
    if (!autoRan.current && initial.trim().length > 0 && user) {
      autoRan.current = true;
      save(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <DetailPageShell
      title="Share to Ledgrly"
      closeTo="/transactions"
      rightSlot={
        <button onClick={() => nav('/share-setup')} className="p-2 rounded-full hover:bg-muted/60 active:scale-90 transition" aria-label="Sharing setup guide">
          <HelpCircle className="w-5 h-5" />
        </button>
      }
    >
      <Card className="border-0 shadow-md rounded-3xl">
        <CardContent className="p-4 space-y-3">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
            AI will parse this into an unsettled transaction. Tag it later from the Inbox.
          </p>
          <Textarea value={text} onChange={e => setText(e.target.value)} rows={8} placeholder="Paste bank SMS, UPI notification, or any receipt text…" className="rounded-2xl text-sm" />
          <Button variant="secondary" onClick={pasteFromClipboard} className="w-full h-10 rounded-2xl gap-1.5">
            <ClipboardPaste className="w-4 h-4" /> Paste from clipboard
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => save()} disabled={busy} className="h-11 rounded-2xl gap-1.5 bg-gradient-to-br from-[#065F46] to-[#10B981] text-white">
              <Sparkles className="w-4 h-4" /> {busy ? 'Parsing…' : 'Save to Inbox'}
            </Button>
            <Button variant="outline" onClick={() => nav('/transactions/inbox')} className="h-11 rounded-2xl gap-1.5">
              <Inbox className="w-4 h-4" /> Open Inbox
            </Button>
          </div>
        </CardContent>
      </Card>

      <button onClick={() => nav('/share-setup')} className="w-full text-left rounded-2xl border-0 shadow-md p-4 bg-gradient-to-br from-[#065F46]/12 to-[#34D399]/15 active:scale-[0.98] transition flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow">
          <Share2 className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold">Share straight from other apps</p>
          <p className="text-[11px] text-muted-foreground">iPhone Shortcut &amp; Android share sheet setup — one time only</p>
        </div>
      </button>
    </DetailPageShell>
  );
}
