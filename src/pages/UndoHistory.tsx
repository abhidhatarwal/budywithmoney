import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import DetailPageShell from '@/components/DetailPageShell';
import { useAuth } from '@/contexts/AuthContext';
import {
  useHistoryState, undo, redo, actionHistoryUser, type HistoryResult,
} from '@/lib/actionHistory';
import { Undo2, Redo2, CheckCircle2, Clock, Loader2, History } from 'lucide-react';

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function UndoHistory() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { undo: undoStack, redo: redoStack } = useHistoryState();
  const [notice, setNotice] = useState<(HistoryResult & { kind: 'undo' | 'redo' }) | { kind: 'undo' | 'redo'; label: string; change: string } | null>(null);
  const [busy, setBusy] = useState<'undo' | 'redo' | null>(null);

  useEffect(() => { actionHistoryUser(user?.id ?? null); }, [user?.id]);

  const runUndo = async () => {
    if (busy || undoStack.length === 0) return;
    setBusy('undo');
    try {
      const res = await undo();
      if (res) setNotice({ kind: 'undo', label: res.label, change: res.change });
      else setNotice({ kind: 'undo', label: 'Nothing to undo', change: 'Your history is empty.' });
      await qc.invalidateQueries();
    } catch (e: any) {
      setNotice({ kind: 'undo', label: 'Undo failed', change: e?.message || 'Please try again.' });
    }
    setBusy(null);
  };

  const runRedo = async () => {
    if (busy || redoStack.length === 0) return;
    setBusy('redo');
    try {
      const res = await redo();
      if (res) setNotice({ kind: 'redo', label: res.label, change: res.change });
      else setNotice({ kind: 'redo', label: 'Nothing to redo', change: 'Redo history is empty.' });
      await qc.invalidateQueries();
    } catch (e: any) {
      setNotice({ kind: 'redo', label: 'Redo failed', change: e?.message || 'Please try again.' });
    }
    setBusy(null);
  };

  const history = [...undoStack].reverse();

  return (
    <DetailPageShell title="Undo Actions" closeTo="/menu">
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Undo or redo your last actions (up to 50 moves). Works on transactions, budget, incoming/outgoing, savings and ledger entries.
        </p>

        {/* Undo / Redo buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={runUndo}
            disabled={undoStack.length === 0 || !!busy}
            className="h-20 rounded-3xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-orange-500/25 flex flex-col items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-40 disabled:shadow-none"
          >
            {busy === 'undo' ? <Loader2 className="w-6 h-6 animate-spin" /> : <Undo2 className="w-6 h-6" />}
            <span className="text-sm font-bold">Undo</span>
            <span className="text-[10px] opacity-80">{undoStack.length} available</span>
          </button>
          <button
            onClick={runRedo}
            disabled={redoStack.length === 0 || !!busy}
            className="h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-indigo-500 text-white shadow-lg shadow-blue-500/25 flex flex-col items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-40 disabled:shadow-none"
          >
            {busy === 'redo' ? <Loader2 className="w-6 h-6 animate-spin" /> : <Redo2 className="w-6 h-6" />}
            <span className="text-sm font-bold">Redo</span>
            <span className="text-[10px] opacity-80">{redoStack.length} available</span>
          </button>
        </div>

        {/* In-page notification of what changed */}
        {notice && (
          <div className={`rounded-3xl border p-4 ${notice.kind === 'undo'
            ? 'bg-amber-500/10 border-amber-500/30'
            : 'bg-blue-500/10 border-blue-500/30'}`}>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${notice.kind === 'undo' ? 'text-amber-500' : 'text-blue-500'}`} />
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">
                  {notice.kind === 'undo' ? 'Undone' : 'Redone'}: {notice.label}
                </p>
                <p className="text-xs text-muted-foreground mt-1 break-words">{notice.change}</p>
              </div>
            </div>
          </div>
        )}

        {/* Action history */}
        <div className="rounded-3xl bg-card border border-border/40 overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border/40 bg-muted/30">
            <History className="w-4 h-4 text-muted-foreground" />
            <p className="text-sm font-semibold text-foreground">Action History</p>
            <span className="text-[10px] text-muted-foreground ml-auto">{history.length} / 50</span>
          </div>
          {history.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground text-sm">No actions yet. Add or edit something first.</p>
          ) : (
            <div className="divide-y divide-border/40 max-h-[55vh] overflow-y-auto">
              {history.map(a => (
                <div key={a.id} className="flex items-start gap-2.5 px-4 py-2.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground mt-1 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-foreground break-words">{a.label}</p>
                    <p className="text-[10px] text-muted-foreground">{timeAgo(a.ts)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DetailPageShell>
  );
}
