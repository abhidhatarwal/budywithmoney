import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Trash2, Sparkles, Tag, ChevronRight } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { toast } from 'sonner';
import { recordAction } from '@/lib/actionHistory';

type Row = { id: string; category: string; amount: number; date: string; notes: string | null };

const DEFAULT_CATEGORIES = [
  'Lifestyle', 'Business', 'Medical', 'Travel', 'Electronics',
  'Home & Furniture', 'Vehicle', 'Education', 'Gifts', 'Events', 'Other',
];

const COLORS = ['#065F46', '#10B981', '#34D399', '#047857', '#059669', '#6EE7B7', '#0D9488', '#14B8A6', '#A7F3D0', '#475569', '#0F766E'];

export default function BigSpendings() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { formatAmount } = useCurrency();
  const { month, year, label } = useMonthYear();
  const [synced, setSynced] = useState<boolean>(() => localStorage.getItem('bigspend_synced') !== '0');
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ category: 'Lifestyle', amount: '', date: new Date().toISOString().slice(0, 10), notes: '' });
  const [customCat, setCustomCat] = useState('');

  const toggleSynced = (v: boolean) => { setSynced(v); localStorage.setItem('bigspend_synced', v ? '1' : '0'); };

  const q = useQuery({
    queryKey: ['big_spendings', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('big_spendings').select('*').order('date', { ascending: false });
      if (error) throw error;
      return (data || []) as Row[];
    },
    enabled: !!user,
  });

  const rows = useMemo(() => {
    const all = q.data || [];
    if (synced) return all;
    return all.filter(r => {
      const d = new Date(r.date);
      return d.getMonth() + 1 === month && d.getFullYear() === year;
    });
  }, [q.data, synced, month, year]);

  const total = rows.reduce((s, r) => s + Number(r.amount), 0);

  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach(r => m.set(r.category, (m.get(r.category) || 0) + Number(r.amount)));
    return Array.from(m.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [rows]);

  const customCatsQ = useQuery({
    queryKey: ['big_spending_categories', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('big_spending_categories').select('name').order('name');
      if (error) throw error;
      return (data || []).map(r => r.name as string);
    },
    enabled: !!user,
  });

  const allCategories = useMemo(() => {
    const set = new Set([...(customCatsQ.data || []), ...DEFAULT_CATEGORIES]);
    (q.data || []).forEach(r => set.add(r.category));
    return Array.from(set);
  }, [q.data, customCatsQ.data]);

  const add = useMutation({
    mutationFn: async () => {
      const category = (customCat.trim() || form.category).trim();
      if (!category) throw new Error('Category required');
      const amount = Number(form.amount);
      if (!amount || amount <= 0) throw new Error('Amount required');
      const { data: ins, error } = await supabase.from('big_spendings').insert({
        user_id: user!.id, category, amount, date: form.date, notes: form.notes || null,
      }).select().single();
      if (error) throw error;
      recordAction(
        `Added big spending · ${category}`,
        { kind: 'insert', table: 'big_spendings', row: ins },
        { kind: 'delete', table: 'big_spendings', row: { id: ins.id } },
      );
    },
    onSuccess: () => {
      toast.success('Big spending recorded');
      setOpenAdd(false);
      setForm({ category: 'Lifestyle', amount: '', date: new Date().toISOString().slice(0, 10), notes: '' });
      setCustomCat('');
      qc.invalidateQueries({ queryKey: ['big_spendings'] });
    },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const prev = (q.data || []).find(r => r.id === id);
      const { error } = await supabase.from('big_spendings').delete().eq('id', id);
      if (error) throw error;
      if (prev) recordAction(
        `Deleted big spending · ${prev.category}`,
        { kind: 'delete', table: 'big_spendings', row: prev },
        { kind: 'insert', table: 'big_spendings', row: prev },
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['big_spendings'] }),
  });

  return (
    <DetailPageShell title="Big Spendings" closeTo="/savings">
      {/* Header stats card */}
      <Card className="border-0 shadow-lg rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#10B981]" /> Total
              </p>
              <p className="text-2xl font-extrabold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent mt-1">{formatAmount(total)}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{rows.length} entries · {synced ? 'All months' : label}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">Sync</span>
                <Switch checked={synced} onCheckedChange={toggleSynced} />
              </div>
              <Button size="sm" onClick={() => setOpenAdd(true)} className="rounded-xl gap-1 h-8">
                <Plus className="w-4 h-4" /> Add
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Pie chart */}
      {byCategory.length > 0 && (
        <Card className="border-0 shadow-sm rounded-3xl">
          <CardContent className="p-4">
            <p className="text-sm font-semibold mb-2">Breakdown</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} innerRadius={45} paddingAngle={2}>
                    {byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => formatAmount(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 mt-2">
              {byCategory.map((c, i) => (
                <div key={c.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="font-medium">{c.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">{((c.value / total) * 100).toFixed(1)}%</span>
                    <span className="font-semibold">{formatAmount(c.value)}</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Entries */}
      <button onClick={() => nav('/big-spendings/categories')} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-card border border-border/40 active:scale-[0.98] transition">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center text-white"><Tag className="w-4 h-4" /></div>
        <div className="flex-1 text-left">
          <p className="text-sm font-semibold">Manage categories</p>
          <p className="text-[10px] text-muted-foreground">Add, rename, or delete your own categories</p>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
      </button>

      <Card className="border-0 shadow-sm rounded-3xl">
        <CardContent className="p-3 space-y-2">
          <p className="text-sm font-semibold px-1">Entries</p>
          {rows.length === 0 && <p className="text-xs text-muted-foreground text-center py-6">No entries yet. Tap Add to log your first big spending.</p>}
          {rows.map(r => (
            <div key={r.id} className="flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-muted/40">
              <button onClick={() => nav(`/big-spendings/entry/${r.id}`)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center text-white text-xs font-bold shrink-0">
                  {r.category.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{r.category}</p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {new Date(r.date).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}
                    {r.notes ? ` · ${r.notes}` : ''}
                  </p>
                </div>
                <p className="text-sm font-bold shrink-0">{formatAmount(Number(r.amount))}</p>
              </button>
              <button onClick={() => del.mutate(r.id)} className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>


      {/* Add dialog */}
      <Dialog open={openAdd} onOpenChange={setOpenAdd}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader><DialogTitle>Add Big Spending</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={form.category} onValueChange={v => { setForm(f => ({ ...f, category: v })); setCustomCat(''); }}>
                <SelectTrigger className="h-10 rounded-xl mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {allCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input value={customCat} onChange={e => setCustomCat(e.target.value)} placeholder="or type a new category" className="h-10 rounded-xl mt-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Amount</Label>
                <Input type="number" step="0.001" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-10 rounded-xl mt-1" />
              </div>
              <div>
                <Label className="text-xs">Date</Label>
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="h-10 rounded-xl mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Notes (optional)</Label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-10 rounded-xl mt-1" />
            </div>
            <Button onClick={() => add.mutate()} disabled={add.isPending} className="w-full h-11 rounded-xl">
              {add.isPending ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DetailPageShell>
  );
}
