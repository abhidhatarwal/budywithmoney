import { useState, useRef, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Bot, Send, Loader2, FileText, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useAuth } from '@/contexts/AuthContext';
import { useBadges } from '@/hooks/useBadges';
import { toast } from 'sonner';
import { parseBadgeActions } from '@/lib/badgeActions';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface Props {
  financialContext: string;
  personalizedGreeting?: string;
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

// Daily-changing insights & quick actions (rotates every day)
const DAILY_INSIGHTS = [
  '💡 Tip: A 20% savings rate is the gold standard. Where are you today?',
  '🎯 Try setting a weekly limit for "fun spend" — small wins add up.',
  '📈 Your future self thanks you for every rupee you invest today.',
  '🛒 Pause 24h before any unplanned purchase over your daily safe-spend.',
  '🧾 Track tiny expenses — they\'re where most budgets quietly leak.',
  '🏦 Emergency fund first. Investments grow better when you don\'t need to dip.',
  '☕ The "latte factor" is real — review subscriptions you forgot about.',
  '🔁 Automate one transfer to savings on payday. Done.',
  '🎁 Reward yourself for hitting savings goals — guilt-free.',
  '📊 Compare this month to last — small trends matter more than single days.',
];

const QUICK_ACTION_SETS = [
  [
    { label: '📊 Weekly insights', q: 'Give me my week-over-week spending insights and trends.' },
    { label: '🚨 Anomaly check', q: 'Detect any unusual spikes or anomalies in my recent spending.' },
    { label: '💡 Save more', q: 'Give me 3 specific tips to save more this cycle.' },
    { label: '🎯 Goal coach', q: 'What should I do before my next salary to hit my goals?' },
  ],
  [
    { label: '🔮 What-if', q: 'What-if I cut discretionary spending by 20%? Show me the impact.' },
    { label: '🍔 Food spend', q: 'How much am I spending on food and dining? Is it healthy?' },
    { label: '🧾 Subscription audit', q: 'Help me audit my recurring subscriptions and bills.' },
    { label: '🔥 Roast me', q: 'Roast my spending honestly but with humour.' },
  ],
  [
    { label: '📈 Investment check', q: 'Am I investing enough as a percentage of my income?' },
    { label: '🛡️ EF status', q: 'Is my emergency fund big enough? What should I aim for?' },
    { label: '💸 Top category', q: 'What\'s my biggest spending category and why?' },
    { label: '🎉 Wins this month', q: 'What financial wins should I celebrate this month?' },
  ],
  [
    { label: '📅 Cycle health', q: 'How many days are left in my salary cycle and how am I tracking?' },
    { label: '🪙 Daily budget', q: 'What\'s a safe daily spend amount for me right now?' },
    { label: '🚀 Next steps', q: 'Give me 3 next-step actions for the rest of this month.' },
    { label: '🧘 Frugal score', q: 'Rate my frugality this month from 1 to 10 with reasoning.' },
  ],
];
const dayIndex = Math.floor(Date.now() / 86400000);
const dailyInsight = DAILY_INSIGHTS[dayIndex % DAILY_INSIGHTS.length];
const dailyActions = QUICK_ACTION_SETS[dayIndex % QUICK_ACTION_SETS.length];

export default function BuddyAI({ financialContext, personalizedGreeting }: Props) {
  const { user } = useAuth();
  const chatKey = CHAT_STORAGE_KEY + (user?.id || 'anon');
  const badges = useBadges();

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
    } catch {}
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
        body: { messages: allMessages, financialContext, currency: currency.code },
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
        body: { messages: [], financialContext, currency: currency.code, generateReport: true },
      });
      if (error) throw error;
      setMessages(prev => [...prev, { role: 'assistant', content: stripMarkdown(`📊 Monthly Financial Report\n\n${data.reply}`) }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Failed to generate report. Try again.' }]);
    }
    setGeneratingReport(false);
  };

  return (
    <Card className="border-0 shadow-sm bg-gradient-to-br from-card to-indigo-50/30 dark:to-indigo-950/20">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="text-sm font-bold text-foreground">Buddy With AI</span>
              <p className="text-[10px] text-muted-foreground">Your financial assistant</p>
            </div>
          </div>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => { setMessages([]); localStorage.removeItem(chatKey); }} className="text-xs h-7 px-2">Clear</Button>
            <Button size="sm" variant="outline" onClick={generateReport} disabled={generatingReport} className="gap-1 text-xs h-7">
              {generatingReport ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
              Report
            </Button>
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
          <Input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask Buddy..." className="h-8 text-xs" disabled={loading} />
          <Button type="submit" size="sm" disabled={loading || !input.trim()} className="h-8 w-8 p-0">
            <Send className="w-3 h-3" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
