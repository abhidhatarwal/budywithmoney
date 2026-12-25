import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DatePickerField from '@/components/DatePickerField';
import { ArrowLeft, Plus, Trash2, Users, CheckCheck } from 'lucide-react';

type SplitEntry = {
  id: string;
  friend: string;
  direction: 'owes_me' | 'i_owe';
  amount: number;
  date: string;
  note?: string;
  month: number;
  year: number;
  settled?: boolean;
};

const KEY_PREFIX = 'bwm_splits_';
const SYNC_KEY = 'bwm_splits_synced';

function loadAll(userId: string): SplitEntry[] {
  try { const raw = localStorage.getItem(KEY_PREFIX + userId); return raw ? JSON.parse(raw) : []; } catch { return []; }
}
function saveAll(userId: string, entries: SplitEntry[]) { try { localStorage.setItem(KEY_PREFIX + userId, JSON.stringify(entries)); } catch { /* ignore */ } }


export default function Splits() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { formatAmount } = useCurrency();
  const { month, year, label } = useMonthYear();
  const uid = user?.id || 'anon';

  const [entries, setEntries] = useState<SplitEntry[]>(() => loadAll(uid));
  const [synced, setSynced] = useState<boolean>(() => localStorage.getItem(SYNC_KEY) === '1');
  useEffect(() => { setEntries(loadAll(uid)); }, [uid]);
  useEffect(() => { saveAll(uid, entries); }, [uid, entries]);

  const toggleSync = (v: boolean) => { setSynced(v); localStorage.setItem(SYNC_KEY, v ? '1' : '0'); };

  const today = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({ friend: '', direction: 'owes_me' as 'owes_me' | 'i_owe', amount: '', date: today, note: '' });



  const visible = useMemo(() => {
    if (synced) return entries;
    return entries.filter(e => e.month === month && e.year === year);
  }, [entries, synced, month, year]);

  const byFriend = useMemo(() => {
    const map: Record<string, SplitEntry[]> = {};
    for (const e of visible) {
      const k = e.friend.trim() || 'Unknown';
      if (!map[k]) map[k] = [];
      map[k].push(e);
    }
    return map;
  }, [visible]);

  const grandOwedToMe = visible.reduce((s, e) => s + (!e.settled && e.direction === 'owes_me' ? e.amount : 0), 0);
  const grandIOwe = visible.reduce((s, e) => s + (!e.settled && e.direction === 'i_owe' ? e.amount : 0), 0);

  const addEntry = () => {
    if (!form.friend.trim() || !Number(form.amount)) return;
    const d = new Date(form.date);
    const entry: SplitEntry = {
      id: crypto.randomUUID(),
      friend: form.friend.trim(),
      direction: form.direction,
      amount: Number(Number(form.amount).toFixed(3)),
      date: form.date,
      note: form.note || undefined,
      month: d.getMonth() + 1,
      year: d.getFullYear(),
    };
    setEntries(prev => [entry, ...prev]);
    setForm({ friend: '', direction: form.direction, amount: '', date: today, note: '' });
  };

  const removeEntry = (id: string) => setEntries(prev => prev.filter(e => e.id !== id));
  const settleFriend = (friend: string) => setEntries(prev => prev.map(e => e.friend === friend ? { ...e, settled: true } : e));




  return (
    <div className="-mx-4 -mt-4">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-3 py-3 gap-2">
          <button onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-base font-semibold flex-1 text-center bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Split Records</h1>
          <div className="w-9" />
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-3 space-y-3">
        <Card className="border-0 shadow-md rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15 dark:from-[#065F46]/25 dark:to-[#10B981]/20">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow"><Users className="w-5 h-5 text-white" /></div>
              <div className="flex-1">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Split Records · {synced ? 'all months' : label}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-emerald-500/10 p-2.5">
                <p className="text-[10px] text-muted-foreground">Owed to me</p>
                <p className="text-lg font-extrabold text-emerald-600">{formatAmount(grandOwedToMe)}</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-[10px] text-muted-foreground">I owe</p>
                <p className="text-lg font-extrabold text-[#065F46] dark:text-[#34D399]">{formatAmount(grandIOwe)}</p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium">Sync across months</span>
              <Switch checked={synced} onCheckedChange={toggleSync} />
            </div>
          </CardContent>
        </Card>




        {/* Add entry */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Friend's name" value={form.friend} onChange={e => setForm(f => ({ ...f, friend: e.target.value }))} className="h-9 text-sm" />
              <Select value={form.direction} onValueChange={(v: 'owes_me' | 'i_owe') => setForm(f => ({ ...f, direction: v }))}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="owes_me">Owes me</SelectItem>
                  <SelectItem value="i_owe">I owe</SelectItem>
                </SelectContent>
              </Select>
              <Input type="number" inputMode="decimal" step="0.001" placeholder="Amount" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-9 text-sm" />
              <DatePickerField value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} className="h-9 text-sm" />
              <Input placeholder="Note (optional)" value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} className="h-9 text-sm col-span-2" />
            </div>
            <Button onClick={addEntry} className="w-full h-9 rounded-xl gap-2 text-sm"><Plus className="w-4 h-4" /> Add Split</Button>
          </CardContent>
        </Card>

        {Object.keys(byFriend).length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-6">No splits</p>
        )}

        {Object.entries(byFriend).sort((a, b) => a[0].localeCompare(b[0])).map(([friend, list]) => {
          const owesMe = list.reduce((s, e) => s + (!e.settled && e.direction === 'owes_me' ? e.amount : 0), 0);
          const iOwe = list.reduce((s, e) => s + (!e.settled && e.direction === 'i_owe' ? e.amount : 0), 0);
          const net = owesMe - iOwe;
          return (
            <Card key={friend} className="border-0 shadow-sm rounded-2xl overflow-hidden">
              <CardContent className="p-0">
                <div className="px-3 py-2 border-b border-border/40 flex items-center gap-2 bg-muted/30">
                  <p className="text-sm font-bold flex-1">{friend}</p>
                  <p className={`text-sm font-bold ${net >= 0 ? 'text-emerald-600 dark:text-[#34D399]' : 'text-muted-foreground'}`}>
                    {net >= 0 ? '+' : ''}{formatAmount(net)}
                  </p>
                  {Math.abs(net) > 0.001 && (
                    <Button size="sm" variant="outline" className="h-7 rounded-lg text-xs gap-1" onClick={() => settleFriend(friend)}><CheckCheck className="w-3 h-3" /> Settle</Button>
                  )}
                </div>
                <div className="divide-y divide-border/40">
                  {list.sort((a, b) => b.date.localeCompare(a.date)).map(e => (
                    <div key={e.id} className={`px-3 py-2 flex items-center gap-2 ${e.settled ? 'opacity-50' : ''}`}>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">
                          <span className={e.direction === 'owes_me' ? 'text-emerald-600 dark:text-[#34D399]' : 'text-muted-foreground'}>
                            {e.direction === 'owes_me' ? 'Owes me' : 'I owe'}
                          </span>
                          {e.settled ? ' · settled' : ''}
                          {e.note ? ` · ${e.note}` : ''}
                        </p>
                        <p className="text-[10px] text-muted-foreground">{e.date}</p>
                      </div>
                      <p className="text-sm font-bold whitespace-nowrap">{formatAmount(e.amount)}</p>
                      <button onClick={() => removeEntry(e.id)} className="p-1.5 rounded-lg hover:bg-muted/60 text-muted-foreground active:scale-90"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

    </div>
  );
}
