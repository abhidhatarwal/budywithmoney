import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useState } from 'react';
import { Award, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export interface BadgeDef {
  id: string;
  label: string;     // emoji + name combined for display
  desc: string;
  detail: string;
  earned: boolean;
  icon?: string;
  name?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  badges: BadgeDef[];
}

export default function BadgesDialog({ open, onOpenChange, badges }: Props) {
  const [selectedBadge, setSelectedBadge] = useState<BadgeDef | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const { user } = useAuth();
  const qc = useQueryClient();
  const earnedCount = badges.filter(b => b.earned).length;

  const clearAll = async () => {
    if (!user) return;
    setClearing(true);
    const { error } = await supabase.from('badges').delete().eq('user_id', user.id);
    setClearing(false);
    setConfirm(false);
    if (error) return toast.error('Failed to clear badges');
    qc.invalidateQueries({ queryKey: ['badges'] });
    toast.success('All badges cleared');
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-sm rounded-2xl bg-gradient-to-br from-card via-card to-[#10B981]/10 border-0 shadow-2xl backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <Award className="w-5 h-5 text-[#10B981]" />
              <span className="bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Badges Earned</span>
            </DialogTitle>
          </DialogHeader>

          {earnedCount > 0 && (
            confirm ? (
              <div className="flex items-center gap-2 p-2 rounded-xl bg-destructive/10">
                <p className="text-xs flex-1">Clear ALL badges? They can be re-earned later.</p>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setConfirm(false)} disabled={clearing}>Cancel</Button>
                <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={clearAll} disabled={clearing}>Yes</Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" className="gap-1.5 self-start text-xs h-7" onClick={() => setConfirm(true)}>
                <Trash2 className="w-3 h-3" /> Clear all badges
              </Button>
            )
          )}

          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {earnedCount === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">No badges earned yet. Keep tracking your finances and chat with Ledgrly AI!</p>
            )}
            {badges.map(b => (
              <button
                key={b.id}
                onClick={() => setSelectedBadge(b)}
                className={`w-full text-left p-3 rounded-xl transition-all duration-300 active:scale-[0.97] ${
                  b.earned
                    ? 'bg-gradient-to-br from-[#10B981]/10 to-[#34D399]/10 hover:from-[#10B981]/20 hover:to-[#34D399]/20 shadow-sm'
                    : 'bg-muted/30 opacity-40'
                }`}
              >
                <p className="text-sm font-bold">{b.label}</p>
                <p className="text-[10px] text-muted-foreground">{b.desc}</p>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedBadge} onOpenChange={() => setSelectedBadge(null)}>
        <DialogContent className="max-w-xs rounded-2xl bg-gradient-to-br from-card to-[#10B981]/10 border-0 shadow-2xl text-center">
          <div className="py-4 space-y-3">
            <p className="text-4xl">{selectedBadge?.icon || selectedBadge?.label.split(' ')[0]}</p>
            <p className="text-lg font-bold text-foreground">{selectedBadge?.name || selectedBadge?.label.split(' ').slice(1).join(' ')}</p>
            <p className="text-sm text-muted-foreground">{selectedBadge?.detail}</p>
            {selectedBadge?.earned ? (
              <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-600">✓ Earned</span>
            ) : (
              <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground">🔒 Locked</span>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
