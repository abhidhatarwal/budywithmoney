import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { type PageKey } from '@/lib/pageSettings';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

interface Props { open: boolean; onOpenChange: (v: boolean) => void; }

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const YEARS = Array.from({ length: 7 }, (_, i) => new Date().getFullYear() - 3 + i);

const PAGES: { key: PageKey; label: string; table: 'salary_budget' | 'incoming' | 'outgoing' | 'transactions' | 'savings' }[] = [
  { key: 'budget', label: 'Salary Budget', table: 'salary_budget' },
  { key: 'incoming', label: 'Incoming', table: 'incoming' },
  { key: 'outgoing', label: 'Outgoing', table: 'outgoing' },
  { key: 'transactions', label: 'Transactions', table: 'transactions' },
  { key: 'savings', label: 'Savings', table: 'savings' },
];

export default function ClearDataDialog({ open, onOpenChange }: Props) {
  const { user } = useAuth();
  const { isEnabled } = usePageAccess();
  const qc = useQueryClient();
  const now = new Date();
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [allMonths, setAllMonths] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const availablePages = PAGES.filter(p => isEnabled(p.key));
  const toggle = (k: string) => setSelected(s => ({ ...s, [k]: !s[k] }));
  const chosenPages = availablePages.filter(p => selected[p.key]);

  const requestClear = () => {
    if (!user) return;
    if (chosenPages.length === 0) { toast.error('Select at least one page.'); return; }
    setConfirmOpen(true);
  };

  const confirmAndClear = async () => {
    if (!user || chosenPages.length === 0) return;
    const scope = allMonths ? 'ALL months' : `${MONTHS[month - 1]} ${year}`;
    const names = chosenPages.map(p => p.label).join(', ');
    setBusy(true);
    try {
      for (const p of chosenPages) {
        const tbl: any = supabase.from(p.table as any);
        let q: any = tbl.delete().eq('user_id', user.id);
        if (!allMonths) {
          if (p.table === 'transactions') {
            const start = `${year}-${String(month).padStart(2, '0')}-01`;
            const endD = new Date(year, month, 1);
            const end = `${endD.getFullYear()}-${String(endD.getMonth() + 1).padStart(2, '0')}-01`;
            q = tbl.delete().eq('user_id', user.id).gte('date', start).lt('date', end);
          } else {
            q = tbl.delete().eq('user_id', user.id).eq('month', month).eq('year', year);
          }
        }
        const { error } = await q;
        if (error) throw error;
      }
      toast.success(`Cleared ${names} (${scope})`);
      qc.invalidateQueries();
      onOpenChange(false);
      setSelected({});
    } catch (e: any) {
      toast.error(e.message || 'Failed to clear data');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-5 h-5" /> Clear Data
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Checkbox id="allmonths" checked={allMonths} onCheckedChange={(v) => setAllMonths(!!v)} />
            <label htmlFor="allmonths" className="text-sm font-medium cursor-pointer">All months / all time</label>
          </div>
          {!allMonths && (
            <div className="grid grid-cols-2 gap-2">
              <Select value={String(month)} onValueChange={v => setMonth(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{YEARS.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-2 pt-2 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase">Pages to clear</p>
            {availablePages.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active finance pages enabled.</p>
            ) : availablePages.map(p => (
              <div key={p.key} className="flex items-center gap-2">
                <Checkbox id={p.key} checked={!!selected[p.key]} onCheckedChange={() => toggle(p.key)} />
                <label htmlFor={p.key} className="text-sm cursor-pointer">{p.label}</label>
              </div>
            ))}
          </div>
          <Button variant="destructive" disabled={busy} onClick={requestClear} className="w-full">
            {busy ? 'Clearing…' : 'Clear Selected Data'}
          </Button>
        </div>
      </DialogContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Permanently clear data?"
        description={`Delete data for ${chosenPages.map(p => p.label).join(', ')} (${allMonths ? 'ALL months' : `${MONTHS[month - 1]} ${year}`})? This cannot be undone.`}
        confirmLabel="Clear Data"
        busy={busy}
        onConfirm={confirmAndClear}
      />
    </Dialog>
  );
}
