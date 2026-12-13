import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Plus, Trash2, Pencil, Save, X, CheckCircle2, Circle } from 'lucide-react';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useLedger, type LedgerEntry } from '@/hooks/useLedger';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  type: 'borrowed' | 'lended';
  /** Optional date window to scope entries to one month/cycle. */
  windowStart?: Date;
  windowEnd?: Date;
  monthLabel?: string;
}

export default function LedgerDialog({ open, onOpenChange, type, windowStart, windowEnd, monthLabel }: Props) {
  const { formatAmount, currency } = useCurrency();
  const ledger = useLedger(type, windowStart, windowEnd);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [adding, setAdding] = useState(false);
  const defaultDate = (() => {
    if (!windowStart || !windowEnd) return new Date().toISOString().split('T')[0];
    const today = new Date();
    if (today >= windowStart && today < windowEnd) return today.toISOString().split('T')[0];
    return windowStart.toISOString().split('T')[0];
  })();
  const [form, setForm] = useState({ person_name: '', amount: '', date: defaultDate, notes: '', group_name: '' });

  const reset = () => { setForm({ person_name: '', amount: '', date: defaultDate, notes: '', group_name: '' }); setEditing(null); setAdding(false); };

  const handleSave = () => {
    const payload = {
      person_name: form.person_name.trim(),
      amount: Number(form.amount),
      date: form.date,
      notes: form.notes || null,
      group_name: form.group_name.trim() || null,
    };
    if (!payload.person_name || !payload.amount) return;
    if (editing) ledger.update.mutate({ id: editing.id, ...payload });
    else ledger.add.mutate(payload);
    reset();
  };

  const startEdit = (e: LedgerEntry) => {
    setEditing(e);
    setAdding(true);
    setForm({ person_name: e.person_name, amount: String(e.amount), date: e.date, notes: e.notes || '', group_name: e.group_name || '' });
  };

  // Group entries by group_name (null/empty -> "Ungrouped")
  const grouped = (ledger.data || []).reduce<Record<string, LedgerEntry[]>>((acc, e) => {
    const key = e.group_name?.trim() || 'Ungrouped';
    (acc[key] ||= []).push(e);
    return acc;
  }, {});
  const groupNames = Object.keys(grouped).sort((a, b) => (a === 'Ungrouped' ? 1 : b === 'Ungrouped' ? -1 : a.localeCompare(b)));
  const knownGroups = Array.from(new Set((ledger.data || []).map(e => e.group_name).filter(Boolean) as string[]));

  const isLended = type === 'lended';
  const title = isLended ? 'Lended' : 'Borrowed';
  const grad = isLended ? 'from-emerald-500 to-teal-400' : 'from-rose-500 to-orange-400';
  const bg = isLended ? 'from-emerald-500/10 via-card to-teal-500/10' : 'from-rose-500/10 via-card to-orange-500/10';

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className={`max-w-md max-h-[88svh] overflow-y-auto rounded-3xl border-0 shadow-2xl backdrop-blur-2xl bg-gradient-to-br ${bg} animate-scale-in`}>
        <DialogHeader>
          <DialogTitle className={`text-xl font-bold bg-gradient-to-r ${grad} bg-clip-text text-transparent`}>
            {title} Ledger
          </DialogTitle>
          {monthLabel && (
            <p className="text-[11px] text-muted-foreground">Showing entries for {monthLabel} only.</p>
          )}
        </DialogHeader>

        <div className="space-y-3">
          {!adding && (
            <Button onClick={() => setAdding(true)} className="w-full rounded-xl gap-2 transition-all duration-300 active:scale-95">
              <Plus className="w-4 h-4" /> Add {title} Entry
            </Button>
          )}

          {adding && (
            <div className="rounded-2xl bg-background/70 backdrop-blur-md p-3 space-y-2 animate-fade-in">
              <Input placeholder="Person name" value={form.person_name} onChange={e => setForm(f => ({ ...f, person_name: e.target.value }))} className="h-9 rounded-lg" />
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" step="0.001" placeholder={`Amount (${currency.symbol})`} value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className="h-9 rounded-lg" />
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="h-9 rounded-lg" />
              </div>
              <Input
                placeholder="Group / Parent ledger (e.g. Bank Accounts) — optional"
                value={form.group_name}
                onChange={e => setForm(f => ({ ...f, group_name: e.target.value }))}
                list="ledger-group-suggestions"
                className="h-9 rounded-lg"
              />
              {knownGroups.length > 0 && (
                <datalist id="ledger-group-suggestions">
                  {knownGroups.map(g => <option key={g} value={g} />)}
                </datalist>
              )}
              <Input placeholder="Notes (optional)" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="h-9 rounded-lg" />
              <div className="flex gap-2">
                <Button onClick={handleSave} className="flex-1 rounded-lg gap-2"><Save className="w-4 h-4" /> {editing ? 'Update' : 'Save'}</Button>
                <Button variant="outline" onClick={reset} className="rounded-lg"><X className="w-4 h-4" /></Button>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-background/60 overflow-hidden">
            {(ledger.data || []).length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">No entries yet.</p>
            )}
            <div className="max-h-80 overflow-y-auto">
              {groupNames.map(g => {
                const entries = grouped[g];
                const groupTotal = entries.reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);
                return (
                  <div key={g} className="border-b border-border/60 last:border-b-0">
                    <div className="grid grid-cols-12 gap-2 px-3 py-1.5 bg-background/40 text-[10px] font-bold uppercase tracking-wider">
                      <div className="col-span-7 text-foreground/80">{g}</div>
                      <div className={`col-span-5 text-right ${isLended ? 'text-emerald-600' : 'text-rose-600'}`}>{formatAmount(groupTotal)}</div>
                    </div>
                    <div className="divide-y divide-border/50">
                      {entries.map(e => (
                        <div key={e.id} className={`grid grid-cols-12 gap-2 px-3 py-2 items-center text-xs ${e.is_settled ? 'opacity-50 line-through' : ''}`}>
                          <div className="col-span-4 truncate">
                            <p className="font-medium text-foreground truncate">{e.person_name}</p>
                            {e.notes && <p className="text-[10px] text-muted-foreground truncate">{e.notes}</p>}
                          </div>
                          <div className={`col-span-3 text-right font-semibold ${isLended ? 'text-emerald-600' : 'text-rose-600'}`}>{formatAmount(Number(e.amount))}</div>
                          <div className="col-span-3 text-muted-foreground">{e.date}</div>
                          <div className="col-span-2 flex justify-end gap-1">
                            <button onClick={() => ledger.update.mutate({ id: e.id, is_settled: !e.is_settled })} className="text-muted-foreground hover:text-emerald-600 active:scale-90 transition-all" title={e.is_settled ? 'Unsettle' : 'Mark settled'}>
                              {e.is_settled ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                            </button>
                            <button onClick={() => startEdit(e)} className="text-muted-foreground hover:text-foreground active:scale-90 transition-all"><Pencil className="w-4 h-4" /></button>
                            <button onClick={() => ledger.remove.mutate(e.id)} className="text-muted-foreground hover:text-destructive active:scale-90 transition-all"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-background/40 text-sm font-bold border-t border-border/60">
              <div className="col-span-7">Total Outstanding</div>
              <div className={`col-span-5 text-right ${isLended ? 'text-emerald-600' : 'text-rose-600'}`}>{formatAmount(ledger.total)}</div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
