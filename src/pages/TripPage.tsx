import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DatePickerField from '@/components/DatePickerField';
import { Plus, Trash2, FileDown, CheckCheck, UserPlus, Share2, Pencil, X } from 'lucide-react';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { TRIP_CATEGORIES, type Trip, type TripExpense, computeNet, loadTrips, saveTrips, tripBalances } from '@/lib/trips';

export type { Trip, TripExpense } from '@/lib/trips';

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { formatAmount, currency } = useCurrency();
  const uid = user?.id || 'anon';

  const [trips, setTrips] = useState<Trip[]>(() => loadTrips(uid));
  useEffect(() => { saveTrips(uid, trips); }, [uid, trips]);

  const trip = trips.find(t => t.id === id);
  const today = new Date().toISOString().split('T')[0];
  const emptyForm = { payer: '', amount: '', date: today, note: '', category: 'Other', mode: 'equal' as 'equal' | 'custom', shares: {} as Record<string, string>, involved: [] as string[] };
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newPerson, setNewPerson] = useState('');
  const [filterPayer, setFilterPayer] = useState('all');
  const [filterCat, setFilterCat] = useState('all');

  useEffect(() => {
    if (trip && !form.payer && trip.participants[0]) {
      setForm(f => ({ ...f, payer: trip.participants[0], involved: trip.participants }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip]);

  const balances = useMemo(() => (trip ? tripBalances(trip) : {}), [trip]);
  const byCategory = useMemo(() => {
    const m: Record<string, number> = {};
    (trip?.expenses || []).forEach(e => { m[e.category || 'Other'] = (m[e.category || 'Other'] || 0) + e.amount; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [trip]);

  if (!trip) return <DetailPageShell title="Trip" closeTo="/trips"><p className="text-sm text-muted-foreground text-center py-8">Trip not found</p></DetailPageShell>;

  const update = (next: Trip) => setTrips(prev => prev.map(t => (t.id === next.id ? next : t)));

  const submitExpense = () => {
    if (!form.payer || !Number(form.amount)) return;
    let shares: Record<string, number> | undefined;
    if (form.mode === 'custom') {
      shares = {};
      trip.participants.forEach(p => { shares![p] = Number(form.shares[p] || 0); });
      const sum = Object.values(shares).reduce((s, v) => s + v, 0);
      if (Math.abs(sum - Number(form.amount)) > 0.01) {
        toast.error(`Custom shares (${sum.toFixed(2)}) must add up to the amount`);
        return;
      }
    }
    const involved = form.mode === 'equal' ? (form.involved.length ? form.involved : trip.participants) : undefined;
    const base: TripExpense = {
      id: editingId || crypto.randomUUID(),
      payer: form.payer,
      amount: Number(Number(form.amount).toFixed(3)),
      date: form.date,
      note: form.note,
      category: form.category,
      mode: form.mode,
      involved,
      shares,
    };
    update({
      ...trip,
      expenses: editingId ? trip.expenses.map(e => (e.id === editingId ? base : e)) : [base, ...trip.expenses],
    });
    setEditingId(null);
    setForm({ ...emptyForm, payer: form.payer, involved: trip.participants });
  };

  const startEdit = (e: TripExpense) => {
    setEditingId(e.id);
    setForm({
      payer: e.payer,
      amount: String(e.amount),
      date: e.date,
      note: e.note || '',
      category: e.category || 'Other',
      mode: e.mode,
      shares: Object.fromEntries(Object.entries(e.shares || {}).map(([k, v]) => [k, String(v)])),
      involved: e.involved || trip.participants,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeExpense = (eid: string) => update({ ...trip, expenses: trip.expenses.filter(e => e.id !== eid) });

  const addPerson = () => {
    const n = newPerson.trim();
    if (!n || trip.participants.includes(n)) return;
    update({ ...trip, participants: [...trip.participants, n] });
    setNewPerson('');
  };
  const removePerson = (p: string) => {
    if (trip.expenses.some(e => e.payer === p)) { toast.error(`${p} has expenses — delete them first`); return; }
    update({ ...trip, participants: trip.participants.filter(x => x !== p) });
  };

  const total = trip.expenses.reduce((s, e) => s + e.amount, 0);
  const net = computeNet(trip);

  const settlePair = (from: string, to: string) => update({ ...trip, settledPairs: [...(trip.settledPairs || []), `${from}>${to}`] });

  const filtered = trip.expenses
    .filter(e => (filterPayer === 'all' ? true : e.payer === filterPayer))
    .filter(e => (filterCat === 'all' ? true : (e.category || 'Other') === filterCat))
    .sort((a, b) => b.date.localeCompare(a.date));

  const shareSummary = async () => {
    const text = [
      `Trip: ${trip.name}`,
      `Total: ${currency.symbol}${total.toFixed(2)}`,
      ...net.map(s => `${s.from} → ${s.to}: ${currency.symbol}${s.amount.toFixed(2)}`),
    ].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: trip.name, text });
      else { await navigator.clipboard.writeText(text); toast.success('Summary copied'); }
    } catch {}
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16); doc.text(`Trip: ${trip.name}`, 14, 16);
    doc.setFontSize(10);
    doc.text(`Participants: ${trip.participants.join(', ')}`, 14, 24);
    doc.text(`Total: ${currency.symbol}${total.toFixed(3)}`, 14, 30);
    autoTable(doc, {
      startY: 36,
      head: [['Date', 'Payer', 'Amount', 'Category', 'Mode', 'Note']],
      body: trip.expenses.map(e => [e.date, e.payer, `${currency.symbol}${e.amount.toFixed(3)}`, e.category || 'Other', e.mode, e.note || '']),
      styles: { fontSize: 9 },
    });
    let y = (doc as any).lastAutoTable.finalY + 8;
    doc.setFontSize(12); doc.text('Balances', 14, y);
    autoTable(doc, {
      startY: y + 4,
      head: [['Person', 'Net']],
      body: Object.entries(balances).map(([p, v]) => [p, `${currency.symbol}${v.toFixed(3)}`]),
      styles: { fontSize: 9 },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
    doc.setFontSize(12); doc.text('Net Settlements', 14, y);
    autoTable(doc, {
      startY: y + 4,
      head: [['From', 'To', 'Amount']],
      body: net.map(s => [s.from, s.to, `${currency.symbol}${s.amount.toFixed(3)}`]),
      styles: { fontSize: 9 },
    });
    doc.save(`${trip.name.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <DetailPageShell title={trip.name} closeTo="/trips" rightSlot={
      <>
        <button onClick={shareSummary} className="p-2 rounded-full bg-[#10B981] text-white hover:bg-[#065F46] active:scale-90 shadow-md" aria-label="Share summary"><Share2 className="w-4 h-4" /></button>
        <button onClick={exportPDF} className="p-2 rounded-full bg-[#065F46] text-white hover:bg-[#065F46]/90 active:scale-90 shadow-md" aria-label="Export PDF"><FileDown className="w-4 h-4" /></button>
      </>
    }>
      <div className="space-y-3">
        <Card className="border-0 shadow-sm rounded-2xl bg-gradient-to-br from-[#065F46]/15 to-[#34D399]/15">
          <CardContent className="p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase font-bold text-muted-foreground">Total Spent</p>
                <p className="text-xl font-extrabold">{formatAmount(total)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase font-bold text-muted-foreground">Per Person</p>
                <p className="text-lg font-bold">{formatAmount(total / Math.max(1, trip.participants.length))}</p>
              </div>
            </div>
            {trip.budget ? (
              <p className="text-[10px] mt-1 text-muted-foreground">
                Budget {formatAmount(trip.budget)} · {formatAmount(Math.max(0, trip.budget - total))} left
              </p>
            ) : null}
            {(trip.startDate || trip.endDate) && (
              <p className="text-[10px] mt-1 text-muted-foreground">{trip.startDate}{trip.endDate ? ` → ${trip.endDate}` : ''}</p>
            )}
          </CardContent>
        </Card>

        {/* Participants */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-3 space-y-2">
            <p className="text-xs font-bold uppercase text-muted-foreground">Participants</p>
            <div className="flex flex-wrap gap-1.5">
              {trip.participants.map(p => (
                <span key={p} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted/60 text-xs font-medium">
                  {p}
                  <button onClick={() => removePerson(p)} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input value={newPerson} onChange={e => setNewPerson(e.target.value)} placeholder="Add person" className="h-9 text-sm" />
              <Button onClick={addPerson} size="sm" className="h-9 rounded-xl gap-1 text-xs"><UserPlus className="w-3.5 h-3.5" /> Add</Button>
            </div>
          </CardContent>
        </Card>

        {/* Add / edit expense */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-3 space-y-2">
            <p className="text-xs font-bold uppercase text-muted-foreground">{editingId ? 'Edit Expense' : 'Add Expense'}</p>
            <Select value={form.payer} onValueChange={v => setForm(f => ({ ...f, payer: v }))}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Payer" /></SelectTrigger>
              <SelectContent>{trip.participants.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
            <Input type="number" inputMode="decimal" step="0.001" placeholder="Amount" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-10 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <DatePickerField value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} className="h-10 text-sm" />
              <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{TRIP_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Input placeholder="Note (optional)" value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} className="h-10 text-sm" />
            <Select value={form.mode} onValueChange={(v: 'equal' | 'custom') => setForm(f => ({ ...f, mode: v }))}>
              <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="equal">Split Equally</SelectItem>
                <SelectItem value="custom">Custom Shares</SelectItem>
              </SelectContent>
            </Select>
            {form.mode === 'equal' ? (
              <div>
                <p className="text-[10px] text-muted-foreground mb-1">Split between</p>
                <div className="flex flex-wrap gap-1.5">
                  {trip.participants.map(p => {
                    const on = form.involved.includes(p);
                    return (
                      <button key={p} onClick={() => setForm(f => ({ ...f, involved: on ? f.involved.filter(x => x !== p) : [...f.involved, p] }))}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${on ? 'bg-primary/15 border-primary/40 text-primary' : 'border-border/50 text-muted-foreground'}`}>
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {trip.participants.map(p => (
                  <Input key={p} type="number" inputMode="decimal" placeholder={p} value={form.shares[p] || ''} onChange={e => setForm(f => ({ ...f, shares: { ...f.shares, [p]: e.target.value } }))} className="h-9 text-xs" />
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Button onClick={submitExpense} className="flex-1 h-10 rounded-xl gap-2"><Plus className="w-4 h-4" /> {editingId ? 'Save Changes' : 'Add Expense'}</Button>
              {editingId && <Button variant="outline" className="h-10 rounded-xl" onClick={() => { setEditingId(null); setForm({ ...emptyForm, payer: form.payer, involved: trip.participants }); }}>Cancel</Button>}
            </div>
          </CardContent>
        </Card>

        {/* Balances */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-0 divide-y divide-border/40">
            <div className="px-3 py-2 bg-muted/30"><p className="text-xs font-bold uppercase">Balances</p></div>
            {trip.participants.map(p => (
              <div key={p} className="px-3 py-2 flex items-center gap-2">
                <p className="flex-1 text-sm font-medium">{p}</p>
                <p className={`text-sm font-bold ${(balances[p] || 0) >= 0 ? 'text-emerald-600 dark:text-[#34D399]' : 'text-muted-foreground'}`}>
                  {(balances[p] || 0) >= 0 ? '+' : ''}{formatAmount(Number((balances[p] || 0).toFixed(3)))}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Category breakdown */}
        {byCategory.length > 0 && (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-3 space-y-1.5">
              <p className="text-xs font-bold uppercase text-muted-foreground">By Category</p>
              {byCategory.map(([c, v]) => (
                <div key={c}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{c}</span>
                    <span className="font-bold">{formatAmount(v)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-0.5">
                    <div className="h-full bg-[#10B981]" style={{ width: `${total ? (v / total) * 100 : 0}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Expenses ledger */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-0">
            <div className="px-3 py-2 bg-muted/30 flex items-center gap-2">
              <p className="text-xs font-bold uppercase flex-1">Expenses Ledger</p>
              <Select value={filterPayer} onValueChange={setFilterPayer}>
                <SelectTrigger className="h-7 w-24 text-[11px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All payers</SelectItem>
                  {trip.participants.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterCat} onValueChange={setFilterCat}>
                <SelectTrigger className="h-7 w-24 text-[11px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {TRIP_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="divide-y divide-border/40">
              {filtered.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No expenses yet</p>}
              {filtered.map(e => (
                <div key={e.id} className="px-3 py-2 flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{e.payer} <span className="text-muted-foreground font-normal">paid</span>{e.note ? ` · ${e.note}` : ''}</p>
                    <p className="text-[10px] text-muted-foreground">{e.date} · {e.category || 'Other'} · {e.mode === 'equal' ? `${(e.involved || trip.participants).length} people` : 'custom'}</p>
                  </div>
                  <p className="text-sm font-bold">{formatAmount(e.amount)}</p>
                  <button onClick={() => startEdit(e)} className="p-1.5 rounded-lg text-primary hover:bg-primary/10"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => removeExpense(e.id)} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted/60"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Settlements */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-0 divide-y divide-border/40">
            <div className="px-3 py-2 bg-muted/30"><p className="text-xs font-bold uppercase">Net Settlements</p></div>
            {net.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">All settled</p>}
            {net.map((s, i) => (
              <div key={i} className="px-3 py-2 flex items-center gap-2">
                <p className="flex-1 text-sm"><span className="font-semibold text-[#065F46] dark:text-[#6EE7B7]">{s.from}</span> → <span className="font-semibold text-emerald-600 dark:text-[#34D399]">{s.to}</span></p>
                <p className="text-sm font-bold">{formatAmount(s.amount)}</p>
                <Button size="sm" variant="outline" className="h-7 rounded-lg text-xs gap-1" onClick={() => settlePair(s.from, s.to)}><CheckCheck className="w-3 h-3" /> Settle</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DetailPageShell>
  );
}
