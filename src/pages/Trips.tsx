import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import DatePickerField from '@/components/DatePickerField';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Plus, Trash2, MapPin, Users, Search, Archive, ArchiveRestore, Copy } from 'lucide-react';
import { type Trip, loadTrips, saveTrips } from '@/lib/trips';

export default function TripsPage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { formatAmount } = useCurrency();
  const uid = user?.id || 'anon';

  const [trips, setTrips] = useState<Trip[]>(() => loadTrips(uid));
  useEffect(() => { setTrips(loadTrips(uid)); }, [uid]);
  useEffect(() => { saveTrips(uid, trips); }, [uid, trips]);

  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({ name: '', people: '', startDate: today, endDate: '', budget: '', notes: '' });

  const list = useMemo(() => trips
    .filter(t => (showArchived ? t.archived : !t.archived))
    .filter(t => t.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.startDate || b.createdAt).localeCompare(a.startDate || a.createdAt)),
    [trips, q, showArchived]);

  const totalOf = (t: Trip) => t.expenses.reduce((s, e) => s + e.amount, 0);
  const grandTotal = list.reduce((s, t) => s + totalOf(t), 0);

  const create = () => {
    const people = form.people.split(',').map(s => s.trim()).filter(Boolean);
    if (!form.name.trim() || people.length < 2) return;
    const t: Trip = {
      id: crypto.randomUUID(),
      name: form.name.trim(),
      participants: people,
      expenses: [],
      startDate: form.startDate || undefined,
      endDate: form.endDate || undefined,
      budget: form.budget ? Number(form.budget) : undefined,
      notes: form.notes || undefined,
      createdAt: new Date().toISOString(),
    };
    setTrips(prev => [t, ...prev]);
    setOpen(false);
    setForm({ name: '', people: '', startDate: today, endDate: '', budget: '', notes: '' });
    nav(`/trips/${t.id}`);
  };

  const remove = (id: string) => setDeleteId(id);
  const toggleArchive = (id: string) => setTrips(prev => prev.map(t => t.id === id ? { ...t, archived: !t.archived } : t));
  const duplicate = (t: Trip) => setTrips(prev => [{ ...t, id: crypto.randomUUID(), name: `${t.name} (copy)`, expenses: [], settledPairs: [], archived: false, createdAt: new Date().toISOString() }, ...prev]);

  return (
    <DetailPageShell title="Trips" closeTo="/transactions" rightSlot={
      <button onClick={() => setOpen(true)} aria-label="New trip" className="p-2 rounded-full bg-[#10B981] text-white hover:bg-[#065F46] active:scale-90 shadow-md"><Plus className="w-4 h-4" /></button>
    }>
      <Card className="border-0 shadow-md rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15 dark:from-[#065F46]/25 dark:to-[#10B981]/20">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow"><MapPin className="w-5 h-5 text-white" /></div>
            <div className="flex-1">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{showArchived ? 'Archived trips' : 'Active trips'}</p>
              <p className="text-2xl font-extrabold">{formatAmount(grandTotal)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground">Trips</p>
              <p className="text-lg font-bold">{list.length}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search trips" className="h-9 pl-8 text-xs" />
            </div>
            <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs gap-1" onClick={() => setShowArchived(v => !v)}>
              {showArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
              {showArchived ? 'Active' : 'Archived'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {list.length === 0 && <p className="text-xs text-muted-foreground text-center py-8">No trips here yet — tap + to start one.</p>}

      {list.map(t => {
        const spent = totalOf(t);
        const pct = t.budget ? Math.min(100, (spent / t.budget) * 100) : 0;
        return (
          <Card key={t.id} className="border-0 shadow-sm rounded-2xl overflow-hidden">
            <CardContent className="p-0">
              <button className="w-full text-left px-4 py-3" onClick={() => nav(`/trips/${t.id}`)}>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold flex-1 truncate">{t.name}</p>
                  <p className="text-sm font-extrabold">{formatAmount(spent)}</p>
                </div>
                <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                  <Users className="w-3 h-3" /> {t.participants.length} people · {t.expenses.length} expenses
                  {t.startDate ? ` · ${t.startDate}${t.endDate ? ` → ${t.endDate}` : ''}` : ''}
                </p>
                {t.budget ? (
                  <div className="mt-2">
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className={`h-full ${pct >= 100 ? 'bg-[#065F46]' : 'bg-[#10B981]'}`} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Budget {formatAmount(t.budget)} · {pct.toFixed(0)}% used</p>
                  </div>
                ) : null}
              </button>
              <div className="flex items-center gap-1 px-3 pb-2">
                <Button variant="ghost" size="sm" className="h-7 rounded-lg text-[11px] gap-1" onClick={() => duplicate(t)}><Copy className="w-3 h-3" /> Duplicate</Button>
                <Button variant="ghost" size="sm" className="h-7 rounded-lg text-[11px] gap-1" onClick={() => toggleArchive(t.id)}>
                  {t.archived ? <ArchiveRestore className="w-3 h-3" /> : <Archive className="w-3 h-3" />} {t.archived ? 'Restore' : 'Archive'}
                </Button>
                <Button variant="ghost" size="sm" className="h-7 rounded-lg text-[11px] gap-1 text-muted-foreground ml-auto" onClick={() => remove(t.id)}><Trash2 className="w-3 h-3" /> Delete</Button>
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>New Trip</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Input placeholder="Trip name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="h-10" />
            <Input placeholder="Participants (comma separated)" value={form.people} onChange={e => setForm(f => ({ ...f, people: e.target.value }))} className="h-10" />
            <div className="grid grid-cols-2 gap-2">
              <DatePickerField value={form.startDate} onChange={v => setForm(f => ({ ...f, startDate: v }))} className="h-10 text-sm" placeholder="Start" />
              <DatePickerField value={form.endDate} onChange={v => setForm(f => ({ ...f, endDate: v }))} className="h-10 text-sm" placeholder="End" />
            </div>
            <Input type="number" inputMode="decimal" placeholder="Trip budget (optional)" value={form.budget} onChange={e => setForm(f => ({ ...f, budget: e.target.value }))} className="h-10" />
            <Input placeholder="Notes (optional)" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-10" />
            <Button onClick={create} className="w-full h-10 rounded-xl">Create Trip</Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(v) => { if (!v) setDeleteId(null); }}
        title="Delete this trip?"
        description="This will remove the trip and all its expenses from this device."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteId) setTrips(prev => prev.filter(t => t.id !== deleteId));
          setDeleteId(null);
        }}
      />
    </DetailPageShell>
  );
}
