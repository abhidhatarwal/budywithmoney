import { useState, useRef, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Bot, Send, Loader2, FileText, ChevronDown, ChevronUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useAuth } from '@/contexts/AuthContext';
import { useBadges } from '@/hooks/useBadges';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { toast } from 'sonner';
import { parseBadgeActions } from '@/lib/badgeActions';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface Props {
  financialContext: string;
  defaultCollapsed?: boolean;
}

function stripMarkdown(text: string): string {
  return text
    // Remove badge instruction lines so users don't see them
    .replace(/\[BADGE:[^\]]+\]/gi, '')
    .replace(/\[BADGE_REMOVE:[^\]]+\]/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/#{1,6}\s/g, '')
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
    .replace(/[""'']/g, '')
    .replace(/"/g, '')
    .replace(/^[-*•]\s/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CHAT_STORAGE_KEY = 'buddy_ai_chat_';

export default function BuddyAI({ financialContext, defaultCollapsed = false }: Props) {
  const { user } = useAuth();
  const chatKey = CHAT_STORAGE_KEY + (user?.id || 'anon');
  const badges = useBadges();
  const { settings: pageSettings } = usePageAccess();
  const [expanded, setExpanded] = useState(!defaultCollapsed);

  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem(chatKey);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { currency } = useCurrency();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(chatKey, JSON.stringify(messages));
    } catch { /* ignore */ }
  }, [messages, chatKey]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;
    const userMsg: Message = { role: 'user', content: text };
    const allMessages = [...messages, userMsg];
    setMessages(allMessages);
    setInput('');
    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('buddy-ai', {
        body: { messages: allMessages, financialContext, currency: currency.code, enabledPages: pageSettings },
      });
      if (error) throw error;
      const reply: string = stripMarkdown(data.reply);
      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
      const actions = parseBadgeActions(data.reply);
      for (const badge of actions.awards) {
        if (badges.data?.some(b => b.code === badge.code)) continue;
        await badges.award.mutateAsync(badge);
        toast.success(`🎉 New badge: ${badge.name}`);
      }
      for (const code of actions.removals) {
        await badges.revoke.mutateAsync(code);
        toast.success(`Badge removed: ${code}`);
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I couldn\'t process that. Please try again.' }]);
    }
    setLoading(false);
  };

  const generateReport = async () => {
    setGeneratingReport(true);
    try {
      const { data, error } = await supabase.functions.invoke('buddy-ai', {
        body: { messages: [], financialContext, currency: currency.code, enabledPages: pageSettings, generateReport: true },
      });
      if (error) throw error;
      setMessages(prev => [...prev, { role: 'assistant', content: stripMarkdown(`📊 Monthly Financial Report\n\n${data.reply}`) }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Failed to generate report. Try again.' }]);
    }
    setGeneratingReport(false);
  };

  if (!expanded) {
    return (
      <Card className="shadow-sm bg-gradient-to-br from-card to-emerald-50/40 dark:to-emerald-950/20 rounded-2xl">
        <CardContent className="px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="w-full flex items-center gap-2.5 text-left group"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shrink-0 shadow-sm">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-foreground">Ledgrly AI</p>
              <p className="text-[10px] text-muted-foreground">Your financial assistant</p>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary group-hover:bg-primary/15 transition">
              Ask <ChevronDown className="w-3 h-3" />
            </span>
          </button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm bg-gradient-to-br from-card to-emerald-50/40 dark:to-emerald-950/20 rounded-2xl">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="text-sm font-bold text-foreground">Ledgrly AI</span>
              <p className="text-[10px] text-muted-foreground">Your financial assistant</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => { setMessages([]); localStorage.removeItem(chatKey); }} className="text-xs h-7 px-2">Clear</Button>
            )}
            {defaultCollapsed && (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse Ledgrly AI"
                className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted/60 active:scale-90 transition"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div ref={scrollRef} className="h-48 overflow-y-auto space-y-2 mb-3 scrollbar-thin">
          {messages.length === 0 && !generatingReport && (
            <div className="flex flex-col items-center justify-center h-full">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={generateReport}
                className="gap-1.5 rounded-full text-xs"
              >
                <FileText className="w-3.5 h-3.5 text-primary" />
                Give me my financial report
              </Button>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
                <p className="whitespace-pre-wrap">{m.content}</p>
              </div>
            </div>
          ))}
          {(loading || generatingReport) && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-2xl px-3 py-2">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              </div>
            </div>
          )}
        </div>

        <form onSubmit={e => { e.preventDefault(); sendMessage(input); }} className="flex gap-2">
          <Input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask Ledgrly..." className="h-9 text-base md:text-xs rounded-xl" disabled={loading} />
          <Button type="submit" size="sm" disabled={loading || !input.trim()} className="h-9 w-9 p-0 shrink-0 rounded-xl">
            <Send className="w-3.5 h-3.5" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
