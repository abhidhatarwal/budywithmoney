import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNetWorthData } from '@/hooks/useNetWorth';
import { useCurrency } from '@/contexts/CurrencyContext';
import { computeNetWorth, splitByKind, type NetWorthRow } from '@/lib/netWorth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { ArrowLeft, Pencil, Check, Trash2, Plus, Scale, Landmark, CreditCard, Sparkles, RotateCcw } from 'lucide-react';

interface AppSource {
  key: string;
  label: string;
  kind: 'asset' | 'liability';
  value: number;
}

type EditTarget =
  | { source: 'app'; key: string; label: string; kind: 'asset' | 'liability'; amount: string; overridden: boolean }
  | { source: 'manual'; id: string; label: string; kind: 'asset' | 'liability'; amount: string };

export default function NetWorth() {
  const nav = useNavigate();
  const { formatAmount } = useCurrency();
  const nw = useNetWorthData();
  const { appSources, rows, totals, items, upsertAppItem, addManual, update, remove } = nw;
  const { assets, liabilities, net } = totals;
  const { assetItems, liabilityItems } = splitByKind(rows);
  const safeAssets = Math.max(0, assets);
  const safeLiab = Math.max(0, liabilities);
  const ratioTotal = safeAssets + safeLiab;
  const assetShare = ratioTotal > 0 ? (safeAssets / ratioTotal) * 100 : 0;
  const liabShare = ratioTotal > 0 ? (safeLiab / ratioTotal) * 100 : 0;

  const [editing, setEditing] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [form, setForm] = useState<{ kind: 'asset' | 'liability'; label: string; amount: string }>({ kind: 'asset', label: '', amount: '' });

  const srcByKey = (key: string): AppSource | undefined => appSources.find(s => s.key === key);

  const toggleApp = (key: string) => {
    const s = srcByKey(key);
    if (!s) return;
    const row = rows.find(r => r.source === 'app' && r.item_key === key);
    upsertAppItem.mutate({ item_key: key, label: row?.label ?? s.label, kind: row?.kind ?? s.kind, included: !(row?.included ?? true) });
  };

  const addManualItem = () => {
    const amount = Number(form.amount);
    if (!form.label.trim() || !Number.isFinite(amount)) return;
    addManual.mutate({ label: form.label.trim(), kind: form.kind, amount });
    setForm({ kind: 'asset', label: '', amount: '' });
    setManualOpen(false);
  };

  const saveEdit = () => {
    if (!editTarget) return;
    const label = editTarget.label.trim();
    if (!label) return;
    if (editTarget.source === 'manual') {
      const amount = Number(editTarget.amount);
      if (!Number.isFinite(amount)) return;
      update.mutate({ id: editTarget.id, label, kind: editTarget.kind, amount });
    } else {
      const override = editTarget.amount.trim() !== '';
      const amount = override ? Number(editTarget.amount) : 0;
      if (override && !Number.isFinite(amount)) return;
      upsertAppItem.mutate({ item_key: editTarget.key, label, kind: editTarget.kind, amount, amount_override: override });
    }
    setEditTarget(null);
  };

  const openEdit = (r: NetWorthRow) => {
    if (r.source === 'manual') {
      if (!r.id) return;
      setEditTarget({ source: 'manual', id: r.id, label: r.label, kind: r.kind, amount: String(r.amount) });
    } else {
      if (!r.item_key) return;
      setEditTarget({ source: 'app', key: r.item_key, label: r.label, kind: r.kind, amount: r.overridden ? String(r.amount) : '', overridden: !!r.overridden });
    }
  };

  const RowList = ({ list, editable }: { list: NetWorthRow[]; editable?: boolean }) => (
    <div className="divide-y divide-border/40">
      {list.length === 0 && <p className="px-4 py-3 text-xs text-muted-foreground">Nothing here yet.</p>}
      {list.map(r => {
        const excluded = !r.included;
        return (
          <div key={r.item_key ?? r.id} className={`flex items-center justify-between px-4 py-2.5 ${excluded ? 'opacity-50' : ''}`}>
            <div className="flex items-center gap-2 min-w-0">
              {r.kind === 'asset'
                ? <Landmark className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                : <CreditCard className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
              <div className="min-w-0">
                <span className="text-sm truncate block">{r.label}</span>
                {r.source === 'app' && (
                  <span className="text-[9px] text-muted-foreground flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-[#10B981]" /> auto{r.overridden ? ' · edited' : ''}
                  </span>
                )}
              </div>
            </div>
            {editable ? (
              <div className="flex items-center gap-1 shrink-0">
                {r.source === 'app' ? (
                  excluded ? (
                    <Button variant="ghost" aria-label={`Restore ${r.label}`} onClick={() => toggleApp(r.item_key ?? '')}
                      className="p-1.5 rounded-lg hover:bg-emerald-500/10 active:scale-90"><RotateCcw className="w-3.5 h-3.5 text-emerald-500" /></Button>
                  ) : (
                    <Button variant="ghost" aria-label={`Remove ${r.label} from net worth`} onClick={() => toggleApp(r.item_key ?? '')}
                      className="p-1.5 rounded-lg hover:bg-muted/60 active:scale-90"><Trash2 className="w-3.5 h-3.5 text-muted-foreground" /></Button>
                  )
                ) : (
                  <Button variant="ghost" aria-label={`Delete ${r.label}`} onClick={() => remove.mutate(r.id ?? '')}
                    className="p-1.5 rounded-lg hover:bg-rose-500/10 active:scale-90"><Trash2 className="w-3.5 h-3.5 text-rose-500" /></Button>
                )}
                <Button variant="ghost" aria-label={`Edit ${r.label}`} onClick={() => openEdit(r)}
                  className="p-1.5 rounded-lg hover:bg-muted/60 active:scale-90"><Pencil className="w-3.5 h-3.5 text-muted-foreground" /></Button>
              </div>
            ) : (
              <span className={`text-sm font-semibold tabular-nums shrink-0 ${r.kind === 'asset' ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatAmount(r.amount)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-md mx-auto flex items-center justify-between px-3 py-3 gap-2">
          <Button variant="ghost" onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition"><ArrowLeft className="w-5 h-5" /></Button>
          <h1 className="text-base font-semibold flex-1 text-center bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Net Worth</h1>
          <Button
            variant={editing ? 'default' : 'outline'}
            size="sm"
            className="h-8 rounded-full text-xs gap-1"
            onClick={() => setEditing(e => !e)}
          >
            {editing ? <><Check className="w-3.5 h-3.5" />Done</> : <><Pencil className="w-3.5 h-3.5" />Edit</>}
          </Button>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Hero */}
        <Card className="border-0 shadow-md rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15 dark:from-[#065F46]/30 dark:to-[#10B981]/20">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow"><Scale className="w-6 h-6 text-white" /></div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Net Worth</p>
                <p className="text-3xl font-extrabold tabular-nums bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">{formatAmount(net)}</p>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              <div
                className="h-2 w-full rounded-full bg-muted/60 overflow-hidden flex gap-0.5"
                role="img"
                aria-label={`Assets ${assetShare.toFixed(0)}%, Liabilities ${liabShare.toFixed(0)}%`}
              >
                {ratioTotal > 0 && (
                  <>
                    {safeAssets > 0 && (
                      <div
                        className="h-full bg-gradient-to-r from-[#065F46] to-[#10B981] transition-all duration-300"
                        style={{ width: `${assetShare}%` }}
                      />
                    )}
                    {safeLiab > 0 && (
                      <div
                        className="h-full bg-rose-500 transition-all duration-300"
                        style={{ width: `${liabShare}%` }}
                      />
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                  Assets <b className="text-emerald-600 dark:text-[#34D399]">{formatAmount(assets)}</b>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Liabilities <b className="text-rose-600">{formatAmount(liabilities)}</b>
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {editing ? (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-0">
              <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">All items</p>
                  <p className="text-[10px] text-muted-foreground">Edit or remove anything — auto-tracked items can be restored later</p>
                </div>
                <Button size="sm" className="h-8 rounded-full text-xs gap-1" onClick={() => setManualOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />Add
                </Button>
              </div>
              <RowList list={rows} editable />
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="border-0 shadow-sm rounded-2xl">
              <CardContent className="p-0">
                <div className="px-4 py-3 border-b border-border/40"><p className="text-sm font-semibold text-emerald-600">Assets</p></div>
                <RowList list={assetItems.filter(i => i.included)} />
              </CardContent>
            </Card>
            <Card className="border-0 shadow-sm rounded-2xl">
              <CardContent className="p-0">
                <div className="px-4 py-3 border-b border-border/40"><p className="text-sm font-semibold text-rose-600">Liabilities</p></div>
                <RowList list={liabilityItems.filter(i => i.included)} />
              </CardContent>
            </Card>
            <p className="text-center text-[11px] text-muted-foreground">Tap Edit to rename, re-amount, remove or add anything.</p>
          </>
        )}
      </div>

      {/* Add manual item */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="rounded-3xl max-w-[92vw]">
          <DialogHeader><DialogTitle className="text-base">Add item</DialogTitle></DialogHeader>
          <div className="flex gap-2">
            {(['asset', 'liability'] as const).map(k => (
              <Button variant="ghost" key={k} onClick={() => setForm(f => ({ ...f, kind: k }))}
                className={`flex-1 rounded-xl py-2 text-sm font-medium border transition ${form.kind === k
                  ? (k === 'asset' ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600' : 'bg-rose-500/15 border-rose-500 text-rose-600')
                  : 'border-border text-muted-foreground'}`}>
                {k === 'asset' ? 'Asset' : 'Liability'}
              </Button>
            ))}
          </div>
          <Input placeholder="Name (e.g. Car, Gold at home)" value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))} />
          <Input type="number" inputMode="decimal" placeholder="Amount" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
          <Button className="w-full rounded-full" disabled={!form.label.trim() || form.amount === ''} onClick={addManualItem}>Add item</Button>
        </DialogContent>
      </Dialog>

      {/* Edit any item */}
      <Dialog open={!!editTarget} onOpenChange={o => !o && setEditTarget(null)}>
        <DialogContent className="rounded-3xl max-w-[92vw]">
          <DialogHeader>
            <DialogTitle className="text-base">{editTarget?.source === 'app' ? 'Edit auto-tracked item' : 'Edit item'}</DialogTitle>
          </DialogHeader>
          {editTarget && (
            <div className="space-y-3">
              <div className="flex gap-2">
                {(['asset', 'liability'] as const).map(k => (
                  <Button variant="ghost" key={k} onClick={() => setEditTarget(s => s && { ...s, kind: k })}
                    className={`flex-1 rounded-xl py-2 text-sm font-medium border transition ${editTarget.kind === k
                      ? (k === 'asset' ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600' : 'bg-rose-500/15 border-rose-500 text-rose-600')
                      : 'border-border text-muted-foreground'}`}>
                    {k === 'asset' ? 'Asset' : 'Liability'}
                  </Button>
                ))}
              </div>
              <Input value={editTarget.label} onChange={e => setEditTarget(s => s && { ...s, label: e.target.value })} placeholder="Name" />
              {editTarget.source === 'app' ? (
                <>
                  <Input
                    type="number" inputMode="decimal"
                    placeholder={`Auto: ${formatAmount(srcByKey(editTarget.key)?.value ?? 0)} — leave empty to keep`}
                    value={editTarget.amount}
                    onChange={e => setEditTarget(s => s && { ...s, amount: e.target.value })}
                  />
                  <p className="text-[10px] text-muted-foreground">Type an amount to override the auto-tracked value, or leave empty to keep tracking it automatically.</p>
                </>
              ) : (
                <Input type="number" inputMode="decimal" placeholder="Amount" value={editTarget.amount} onChange={e => setEditTarget(s => s && { ...s, amount: e.target.value })} />
              )}
              <Button className="w-full rounded-full" onClick={saveEdit}>Save changes</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
