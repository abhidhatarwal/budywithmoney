import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Save, Trash2, Plus, X, Pencil } from 'lucide-react';
import { useCurrency } from '@/contexts/CurrencyContext';
import type { PersonOwed } from '@/hooks/useBudgetData';

export type EntryKind = 'budget' | 'incoming' | 'outgoing';

export interface EntryDetailValue {
  id?: string;
  name: string;
  amount: number;
  isFromOthers?: boolean;
  isLocked?: boolean; // for ledger-backed virtual rows (Borrowed/Lended)
  people?: PersonOwed[];
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: EntryKind;
  value: EntryDetailValue | null;
  onSave: (next: EntryDetailValue) => void;
  onDelete?: () => void;
}

const GRADIENT: Record<EntryKind, string> = {
  budget: 'from-blue-500/15 via-card to-indigo-500/15',
  incoming: 'from-emerald-500/15 via-card to-teal-500/15',
  outgoing: 'from-rose-500/15 via-card to-orange-500/15',
};
const TITLE_GRAD: Record<EntryKind, string> = {
  budget: 'from-blue-500 to-indigo-400',
  incoming: 'from-emerald-500 to-teal-400',
  outgoing: 'from-rose-500 to-orange-400',
};
const ACTION_GRAD: Record<EntryKind, string> = {
  budget: 'from-blue-500 via-indigo-500 to-violet-500',
  incoming: 'from-emerald-500 via-teal-500 to-cyan-500',
  outgoing: 'from-rose-500 via-orange-500 to-amber-500',
};
const NAME_LABEL: Record<EntryKind, string> = {
  budget: 'Category Name', incoming: 'Source Name', outgoing: 'Category Name',
};
const AMOUNT_LABEL: Record<EntryKind, string> = {
  budget: 'Planned Amount', incoming: 'Amount', outgoing: 'Amount',
};

export default function EntryDetailDialog({ open, onOpenChange, kind, value, onSave, onDelete }: Props) {
  const { formatAmount, currency } = useCurrency();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [people, setPeople] = useState<PersonOwed[]>([]);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (value) {
      setName(value.name);
      setAmount(String(value.amount));
      setPeople(value.people || []);
      setEditing(!value.id);
    }
  }, [value, open]);

  if (!value) return null;
  const isNew = !value.id;
  const isFromOthers = !!value.isFromOthers;
  const isLocked = !!value.isLocked;

  const peopleTotal = people.reduce((s, p) => s + Number(p.amount || 0), 0);
  const effectiveAmount = isFromOthers ? peopleTotal : Number(amount || 0);

  const handlePersonChange = (id: string, field: 'name' | 'amount', val: string) => {
    setPeople(ps => ps.map(p => p.id === id ? { ...p, [field]: field === 'amount' ? Number(val) : val } : p));
  };
  const addPerson = () => setPeople(ps => [...ps, { id: crypto.randomUUID(), name: '', amount: 0 }]);
  const removePerson = (id: string) => setPeople(ps => ps.filter(p => p.id !== id));

  const handleSave = () => {
    onSave({
      id: value.id, name: name.trim() || value.name, amount: effectiveAmount,
      isFromOthers, people: isFromOthers ? people : undefined,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`max-w-md w-[95vw] max-h-[85svh] overflow-y-auto rounded-3xl border-0 shadow-2xl backdrop-blur-2xl bg-gradient-to-br ${GRADIENT[kind]} animate-scale-in p-5 sm:p-6
          top-4 translate-y-0 sm:top-1/2 sm:-translate-y-1/2`}
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <DialogHeader>
          <DialogTitle className={`text-xl font-bold bg-gradient-to-r ${TITLE_GRAD[kind]} bg-clip-text text-transparent`}>
            {isNew ? `Add ${kind === 'incoming' ? 'Source' : 'Category'}` : name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {/* Read-only summary */}
          {!editing && !isNew && !isFromOthers && (
            <div className="rounded-2xl bg-background/70 backdrop-blur-md p-4 space-y-2 ring-1 ring-border/40">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{NAME_LABEL[kind]}</span>
                <span className="font-medium text-foreground">{value.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{AMOUNT_LABEL[kind]}</span>
                <span className="font-bold text-foreground">{formatAmount(value.amount)}</span>
              </div>
              {isLocked && (
                <p className="text-[10px] text-muted-foreground pt-1 border-t border-border/40">
                  Auto-managed from your ledger. Edit individual entries from the ledger button on the page.
                </p>
              )}
            </div>
          )}

          {/* Editable */}
          {(editing || isNew) && !isFromOthers && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{NAME_LABEL[kind]}</label>
                <Input value={name} onChange={e => setName(e.target.value)} className="h-11 rounded-xl bg-background/80 text-base" autoFocus />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{AMOUNT_LABEL[kind]} ({currency.symbol})</label>
                <Input type="number" inputMode="decimal" step="0.001" value={amount} onChange={e => setAmount(e.target.value)} className="h-11 rounded-xl bg-background/80 text-base" />
                {!isNew && <p className="text-[10px] text-muted-foreground">Current: {formatAmount(value.amount)}</p>}
              </div>
            </>
          )}

          {/* From Others */}
          {isFromOthers && (
            <div className="space-y-2">
              {(editing || isNew) && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{NAME_LABEL[kind]}</label>
                  <Input value={name} onChange={e => setName(e.target.value)} className="h-11 rounded-xl bg-background/80 text-base" />
                </div>
              )}
              <div className="rounded-2xl bg-background/70 backdrop-blur-md p-3 ring-1 ring-border/40">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-foreground uppercase tracking-wide">People who owe you</span>
                  <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={addPerson}>
                    <Plus className="w-3 h-3" /> Add
                  </Button>
                </div>
                {people.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No entries yet.</p>}
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {people.map(p => (
                    <div key={p.id} className="flex gap-2 items-center">
                      <Input placeholder="Name" value={p.name} onChange={e => handlePersonChange(p.id, 'name', e.target.value)} className="h-9 text-sm flex-1 rounded-lg bg-background/80" />
                      <Input type="number" inputMode="decimal" step="0.001" placeholder="Amount" value={p.amount || ''} onChange={e => handlePersonChange(p.id, 'amount', e.target.value)} className="h-9 text-sm w-24 text-right rounded-lg bg-background/80" />
                      <button type="button" onClick={() => removePerson(p.id)} className="text-muted-foreground hover:text-destructive transition-all active:scale-90"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between mt-3 pt-2 border-t border-border/50 text-sm font-semibold">
                  <span className="text-foreground">Total</span>
                  <span className="text-emerald-600">{formatAmount(peopleTotal)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Bigger, gradient action buttons */}
          <div className="flex gap-2 pt-1">
            {!editing && !isNew ? (
              <>
                {!isLocked && (
                  <Button onClick={() => setEditing(true)} className={`flex-1 h-12 rounded-2xl gap-2 text-base font-semibold shadow-lg bg-gradient-to-r ${ACTION_GRAD[kind]} text-white border-0 transition-all duration-300 active:scale-95 hover:shadow-xl`}>
                    <Pencil className="w-5 h-5" /> Edit
                  </Button>
                )}
                {onDelete && !isLocked && (
                  <Button onClick={() => { onDelete(); onOpenChange(false); }} className="h-12 px-5 rounded-2xl gap-2 font-semibold shadow-lg bg-gradient-to-r from-red-500 to-rose-600 text-white border-0 transition-all duration-300 active:scale-95 hover:shadow-xl">
                    <Trash2 className="w-5 h-5" />
                  </Button>
                )}
                {isLocked && (
                  <Button onClick={() => onOpenChange(false)} variant="outline" className="flex-1 h-12 rounded-2xl">Close</Button>
                )}
              </>
            ) : (
              <>
                <Button onClick={handleSave} className={`flex-1 h-12 rounded-2xl gap-2 text-base font-semibold shadow-lg bg-gradient-to-r ${ACTION_GRAD[kind]} text-white border-0 transition-all duration-300 active:scale-95 hover:shadow-xl`}>
                  <Save className="w-5 h-5" /> Save
                </Button>
                <Button variant="outline" onClick={() => isNew ? onOpenChange(false) : setEditing(false)} className="h-12 rounded-2xl px-5 transition-all duration-300 active:scale-95">
                  <X className="w-5 h-5" />
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
