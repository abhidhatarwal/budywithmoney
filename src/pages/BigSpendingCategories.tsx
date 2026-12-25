import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import DetailPageShell from '@/components/DetailPageShell';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Plus, Trash2, Save } from 'lucide-react';
import { toast } from 'sonner';

type Cat = { id: string; name: string; color: string | null; icon: string | null };

const PALETTE = ['#065F46','#10B981','#34D399','#047857','#059669','#6EE7B7','#0D9488','#14B8A6','#A7F3D0','#475569'];

export default function BigSpendingCategoriesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(PALETTE[0]);
  const [newIcon, setNewIcon] = useState('💸');
  const [deleteCatId, setDeleteCatId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['big_spending_categories', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('big_spending_categories').select('*').order('name');
      if (error) throw error;
      return (data || []) as Cat[];
    },
    enabled: !!user,
  });

  const add = useMutation({
    mutationFn: async () => {
      const name = newName.trim();
      if (!name) throw new Error('Name required');
      const { error } = await supabase.from('big_spending_categories').insert({ user_id: user!.id, name, color: newColor, icon: newIcon });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Category added'); setNewName(''); qc.invalidateQueries({ queryKey: ['big_spending_categories'] }); },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const update = useMutation({
    mutationFn: async (c: Cat) => {
      const { error } = await supabase.from('big_spending_categories').update({ name: c.name, color: c.color, icon: c.icon }).eq('id', c.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['big_spending_categories'] }); },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('big_spending_categories').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['big_spending_categories'] }),
  });

  const [draft, setDraft] = useState<Record<string, Cat>>({});

  return (
    <DetailPageShell title="Big Spending Categories" closeTo="/big-spendings">
      <Card className="border-0 shadow-md rounded-3xl">
        <CardContent className="p-3 space-y-2">
          <p className="text-xs font-semibold px-1">Add new</p>
          <div className="flex gap-2">
            <Input value={newIcon} onChange={e => setNewIcon(e.target.value.slice(0, 2))} className="h-11 w-14 rounded-xl text-center text-lg" placeholder="🎁" />
            <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Category name" className="h-11 rounded-xl flex-1" />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {PALETTE.map(c => (
              <button key={c} onClick={() => setNewColor(c)} className={`w-7 h-7 rounded-full shrink-0 border-2 ${newColor === c ? 'border-foreground' : 'border-transparent'}`} style={{ background: c }} />
            ))}
          </div>
          <Button onClick={() => add.mutate()} disabled={add.isPending} className="w-full h-10 rounded-2xl gap-1.5"><Plus className="w-4 h-4" /> Add</Button>
        </CardContent>
      </Card>

      <Card className="border-0 shadow-sm rounded-3xl">
        <CardContent className="p-3 space-y-2">
          <p className="text-xs font-semibold px-1">Your categories</p>
          {(q.data || []).length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No custom categories yet.</p>}
          {(q.data || []).map(c => {
            const d = draft[c.id] || c;
            const dirty = draft[c.id] && (draft[c.id].name !== c.name || draft[c.id].color !== c.color || draft[c.id].icon !== c.icon);
            return (
              <div key={c.id} className="flex items-center gap-2 px-2 py-2 rounded-2xl bg-muted/40">
                <Input value={d.icon || ''} onChange={e => setDraft(x => ({ ...x, [c.id]: { ...d, icon: e.target.value.slice(0, 2) } }))} className="h-9 w-11 rounded-lg text-center" />
                <Input value={d.name} onChange={e => setDraft(x => ({ ...x, [c.id]: { ...d, name: e.target.value } }))} className="h-9 rounded-lg flex-1" />
                <div className="flex items-center gap-1">
                  {PALETTE.slice(0, 5).map(pc => (
                    <button key={pc} onClick={() => setDraft(x => ({ ...x, [c.id]: { ...d, color: pc } }))} className={`w-5 h-5 rounded-full border ${d.color === pc ? 'border-foreground' : 'border-transparent'}`} style={{ background: pc }} />
                  ))}
                </div>
                {dirty && <button onClick={() => update.mutate(d)} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10"><Save className="w-4 h-4" /></button>}
                <button onClick={() => setDeleteCatId(c.id)} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted/60"><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={!!deleteCatId}
        onOpenChange={(v) => { if (!v) setDeleteCatId(null); }}
        title="Delete category?"
        description="This removes the custom big-spending category."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteCatId) del.mutate(deleteCatId);
          setDeleteCatId(null);
        }}
      />
    </DetailPageShell>
  );
}
