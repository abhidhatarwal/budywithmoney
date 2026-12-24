import { useState, useRef, useEffect, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Bot, Send, Loader2, FileText, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useAuth } from '@/contexts/AuthContext';
import { useBadges } from '@/hooks/useBadges';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { type PageKey } from '@/lib/pageSettings';
import { toast } from 'sonner';
import { parseBadgeActions } from '@/lib/badgeActions';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface Props {
  financialContext: string;
  personalizedGreeting?: string;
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

interface DailyInsight {
  text: string;
  requires?: PageKey[];
}

interface QuickAction {
  label: string;
  q: string;
  requires?: PageKey[];
}

const DAILY_INSIGHTS: DailyInsight[] = [
  { text: '💡 Tip: A 20% savings rate is the gold standard. Where are you today?', requires: ['savings', 'budget'] },
  { text: '🎯 Try setting a weekly limit for discretionary spend — small wins add up.', requires: ['transactions'] },
  { text: '📈 Your future self thanks you for every unit you invest today.', requires: ['savings'] },
  { text: '🛒 Pause 24h before any unplanned purchase.', requires: ['transactions'] },
  { text: '🧾 Track tiny expenses — they\'re where most spending quietly leaks.', requires: ['transactions'] },
  { text: '🏦 Emergency fund first. Investments grow better when you don\'t need to dip.', requires: ['savings'] },
  { text: '☕ Review recurring subscriptions and bills you forgot about.', requires: ['outgoing'] },
  { text: '🔁 Automate one transfer to savings each month. Done.', requires: ['savings'] },
  { text: '🎁 Celebrate financial milestones — small wins build momentum.' },
  { text: '📊 Compare this month to last — small trends matter more than single days.' },
];

const QUICK_ACTIONS: QuickAction[] = [
  { label: '📊 Spending insights', q: 'Give me my spending insights and trends.', requires: ['transactions'] },
  { label: '🚨 Anomaly check', q: 'Detect any unusual spikes or anomalies in my recent spending.', requires: ['transactions'] },
  { label: '💡 Save more', q: 'Give me 3 specific tips to save more this month.', requires: ['savings'] },
  { label: '🎯 Goal coach', q: 'What should I do before my next salary to hit my budget goals?', requires: ['budget'] },
  { label: '🔮 What-if', q: 'What-if I cut discretionary spending by 20%? Show me the impact.', requires: ['transactions'] },
  { label: '🍔 Food spend', q: 'How much am I spending on food and dining? Is it healthy?', requires: ['transactions'] },
  { label: '🧾 Bills audit', q: 'Help me audit my outgoing obligations and bills.', requires: ['outgoing'] },
  { label: '🔥 Roast me', q: 'Roast my spending honestly but with humour.', requires: ['transactions'] },
  { label: '📈 Investment check', q: 'Am I investing enough across my savings categories?', requires: ['savings'] },
  { label: '🛡️ EF status', q: 'Is my emergency fund big enough? What should I aim for?', requires: ['savings'] },
  { label: '💸 Top category', q: 'What\'s my biggest spending category and why?', requires: ['transactions'] },
  { label: '📅 Cycle health', q: 'How many days are left in my salary cycle and how is my budget tracking?', requires: ['budget'] },
  { label: '🪙 Cash flow', q: 'Summarize my incoming vs outgoing balance right now.', requires: ['incoming', 'outgoing'] },
  { label: '🎉 Wins this month', q: 'What financial wins should I celebrate this month?' },
  { label: '🏅 My badges', q: 'Review my current badges and financial habits.' },
];

const dayIndex = Math.floor(Date.now() / 86400000);

export default function BuddyAI({ financialContext, personalizedGreeting, defaultCollapsed = false }: Props) {
  const { user } = useAuth();
  const chatKey = CHAT_STORAGE_KEY + (user?.id || 'anon');
  const badges = useBadges();
  const { settings: pageSettings, isEnabled } = usePageAccess();
  const [expanded, setExpanded] = useState(!defaultCollapsed);

  const dailyInsight = useMemo(() => {
    const eligible = DAILY_INSIGHTS.filter(d => !d.requires || d.requires.every(k => isEnabled(k)));
    const pool = eligible.length > 0 ? eligible : DAILY_INSIGHTS.filter(d => !d.requires);
    return pool[dayIndex % pool.length]?.text ?? '🎁 Celebrate financial milestones — small wins build momentum.';
  }, [isEnabled]);

  const dailyActions = useMemo(() => {
    const eligible = QUICK_ACTIONS.filter(a => !a.requires || a.requires.every(k => isEnabled(k)));
    if (eligible.length <= 4) return eligible;
    const start = (dayIndex * 4) % eligible.length;
    return Array.from({ length: 4 }, (_, i) => eligible[(start + i) % eligible.length]);
  }, [isEnabled]);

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
        <CardContent className="p-3.5 space-y-2.5">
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
              <p className="text-[11px] text-muted-foreground truncate">
                {personalizedGreeting || dailyInsight}
              </p>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary group-hover:bg-primary/15 transition">
              Ask <ChevronDown className="w-3 h-3" />
            </span>
          </button>

          {dailyActions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin">
              {dailyActions.slice(0, 3).map(b => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => {
                    setExpanded(true);
                    sendMessage(b.q);
                  }}
                  className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition active:scale-95 font-medium"
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}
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
            <Button size="sm" variant="ghost" onClick={() => { setMessages([]); localStorage.removeItem(chatKey); }} className="text-xs h-7 px-2">Clear</Button>
            <Button size="sm" variant="outline" onClick={generateReport} disabled={generatingReport} className="gap-1 text-xs h-7">
              {generatingReport ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
              Report
            </Button>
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
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
              <Sparkles className="w-6 h-6" />
              {personalizedGreeting && (
                <p className="text-xs text-center font-semibold text-primary px-2">{personalizedGreeting}</p>
              )}
              <p className="text-xs text-center font-medium text-foreground/80">{dailyInsight}</p>
              <p className="text-[10px] text-center">Tap a quick action — or type below.</p>
              <div className="flex flex-wrap gap-1 justify-center">
                {dailyActions.map(b => (
                  <button key={b.label} onClick={() => sendMessage(b.q)} className="text-[10px] px-2 py-1 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors active:scale-95">{b.label}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
                <p className="whitespace-pre-wrap">{m.content}</p>
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-2xl px-3 py-2">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              </div>
            </div>
          )}
        </div>

        <form onSubmit={e => { e.preventDefault(); sendMessage(input); }} className="flex gap-2">
          <Input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask Ledgrly..." className="h-8 text-xs" disabled={loading} />
          <Button type="submit" size="sm" disabled={loading || !input.trim()} className="h-8 w-8 p-0">
            <Send className="w-3 h-3" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
