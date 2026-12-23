import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useBadges } from '@/hooks/useBadges';
import DetailPageShell from '@/components/DetailPageShell';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Search, UserPlus, Check, X, Award, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type Profile = { user_id: string; display_name: string | null; username: string | null; avatar_url: string | null };
type Friendship = { id: string; requester_id: string; addressee_id: string; status: 'pending'|'accepted'|'blocked' };

export default function FriendsPage() {
  const nav = useNavigate();
  const { features } = useBetaFeatures();

  const { user } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [shareFor, setShareFor] = useState<{ id: string; name: string } | null>(null);
  const [viewProfile, setViewProfile] = useState<Profile | null>(null);
  const badges = useBadges();

  const friendships = useQuery({
    queryKey: ['friendships', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('friendships' as any).select('*');
      if (error) throw error;
      return ((data || []) as unknown) as Friendship[];
    },
    enabled: !!user,
  });

  const allLinkedIds = (friendships.data || []).flatMap(f => [f.requester_id, f.addressee_id]);
  const profilesQ = useQuery({
    queryKey: ['friend_profiles', allLinkedIds.join(',')],
    queryFn: async () => {
      if (allLinkedIds.length === 0) return [] as Profile[];
      const { data, error } = await supabase.rpc('get_profiles_public' as any, { ids: allLinkedIds });
      if (error) throw error;
      return ((data || []) as unknown) as Profile[];
    },
    enabled: !!user && allLinkedIds.length > 0,
  });
  const pmap = new Map((profilesQ.data || []).map(p => [p.user_id, p]));

  const search = useQuery({
    queryKey: ['profile_search', q],
    queryFn: async () => {
      const term = q.trim();
      if (term.length < 2) return [] as Profile[];
      const { data, error } = await supabase.rpc('search_profiles' as any, { term });
      if (error) throw error;
      return (((data || []) as unknown) as Profile[]).filter(p => p.user_id !== user?.id);
    },
    enabled: !!user && q.trim().length >= 2,
  });

  const sendRequest = useMutation({
    mutationFn: async (toId: string) => {
      const { error } = await supabase.from('friendships' as any).insert({ requester_id: user!.id, addressee_id: toId, status: 'pending' });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Request sent'); qc.invalidateQueries({ queryKey: ['friendships'] }); },
    onError: (e: any) => toast.error(e.message || 'Failed'),
  });

  const respond = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'accepted'|'blocked' }) => {
      const { error } = await supabase.from('friendships' as any).update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friendships'] }),
  });

  const removeFriend = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('friendships' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friendships'] }),
  });

  const accepted = (friendships.data || []).filter(f => f.status === 'accepted');
  const incoming = (friendships.data || []).filter(f => f.status === 'pending' && f.addressee_id === user?.id);
  const sent = (friendships.data || []).filter(f => f.status === 'pending' && f.requester_id === user?.id);
  const linkedSet = new Set(allLinkedIds);

  const otherId = (f: Friendship) => f.requester_id === user?.id ? f.addressee_id : f.requester_id;
  const label = (p?: Profile) => p?.display_name || p?.username || 'User';

  const shareBadge = async (badge: { code: string; name: string; icon: string | null }) => {
    if (!shareFor) return;
    const { error } = await supabase.from('shared_badges' as any).insert({
      from_user_id: user!.id, to_user_id: shareFor.id, badge_code: badge.code, badge_name: badge.name, badge_icon: badge.icon,
    });
    if (error) return toast.error(error.message);
    toast.success(`Shared with ${shareFor.name}`);
    setShareFor(null);
  };

  return (
    <DetailPageShell title="Friends" closeTo="/menu">
      <div className="space-y-3">
        {features.friendsActivity && <button onClick={() => nav('/friends/activity')} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-gradient-to-br from-[#065F46]/12 via-[#10B981]/10 to-[#34D399]/15 border border-border/40 active:scale-[0.98] transition">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center text-white text-sm font-bold">✨</div>
          <div className="flex-1 text-left">
            <p className="text-sm font-semibold">Friends Activity</p>
            <p className="text-[10px] text-muted-foreground">Recent badges, trips & last-seen</p>
          </div>
          <span className="text-muted-foreground">›</span>
        </button>}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-3 space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by username or name" className="h-10 pl-9 rounded-xl" />
            </div>
            {q.trim().length >= 2 && (
              <div className="space-y-1.5">
                {(search.data || []).length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No matches</p>}
                {(search.data || []).map(p => {
                  const already = linkedSet.has(p.user_id);
                  return (
                    <div key={p.user_id} className="flex items-center gap-2 px-2 py-2 rounded-xl bg-muted/40">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center text-white text-xs font-bold">{label(p).charAt(0).toUpperCase()}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{label(p)}</p>
                        {p.username && <p className="text-[10px] text-muted-foreground">@{p.username}</p>}
                      </div>
                      <Button size="sm" disabled={already || sendRequest.isPending} onClick={() => sendRequest.mutate(p.user_id)} className="h-8 rounded-xl gap-1 text-xs">
                        <UserPlus className="w-3.5 h-3.5" /> {already ? 'Linked' : 'Add'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Tabs defaultValue="friends" className="w-full">
          <TabsList className="grid grid-cols-3 w-full h-10 rounded-xl">
            <TabsTrigger value="friends" className="text-xs">Friends ({accepted.length})</TabsTrigger>
            <TabsTrigger value="incoming" className="text-xs">Requests ({incoming.length})</TabsTrigger>
            <TabsTrigger value="sent" className="text-xs">Sent ({sent.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="friends" className="space-y-2 mt-3">
            {accepted.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No friends yet</p>}
            {accepted.map(f => {
              const p = pmap.get(otherId(f));
              return (
                <div key={f.id} className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-card border border-border/40">
                  <button onClick={() => p && setViewProfile(p)} className="flex items-center gap-2 flex-1 min-w-0 text-left active:scale-[0.98] transition">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-sm font-bold overflow-hidden">
                      {p?.avatar_url ? <img src={p.avatar_url} alt="" className="w-full h-full object-cover" /> : label(p).charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{label(p)}</p>
                      {p?.username && <p className="text-[10px] text-muted-foreground">@{p.username}</p>}
                    </div>
                  </button>
                  <Button size="sm" variant="outline" className="h-8 rounded-xl gap-1 text-xs" onClick={() => setShareFor({ id: otherId(f), name: label(p) })}>
                    <Award className="w-3.5 h-3.5" /> Share
                  </Button>
                  <button onClick={() => removeFriend.mutate(f.id)} className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
          </TabsContent>

          <TabsContent value="incoming" className="space-y-2 mt-3">
            {incoming.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No pending requests</p>}
            {incoming.map(f => {
              const p = pmap.get(otherId(f));
              return (
                <div key={f.id} className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-card border border-border/40">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#10B981] to-[#34D399] flex items-center justify-center text-[#065F46] text-sm font-bold">{label(p).charAt(0).toUpperCase()}</div>
                  <div className="flex-1 min-w-0"><p className="text-sm font-semibold truncate">{label(p)}</p></div>
                  <Button size="sm" className="h-8 w-8 p-0 rounded-xl" onClick={() => respond.mutate({ id: f.id, status: 'accepted' })}><Check className="w-4 h-4" /></Button>
                  <Button size="sm" variant="outline" className="h-8 w-8 p-0 rounded-xl" onClick={() => removeFriend.mutate(f.id)}><X className="w-4 h-4" /></Button>
                </div>
              );
            })}
          </TabsContent>

          <TabsContent value="sent" className="space-y-2 mt-3">
            {sent.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No sent requests</p>}
            {sent.map(f => {
              const p = pmap.get(otherId(f));
              return (
                <div key={f.id} className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-card border border-border/40">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#065F46] to-[#34D399] flex items-center justify-center text-white text-sm font-bold">{label(p).charAt(0).toUpperCase()}</div>
                  <div className="flex-1 min-w-0"><p className="text-sm font-semibold truncate">{label(p)}</p></div>
                  <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs" onClick={() => removeFriend.mutate(f.id)}>Cancel</Button>
                </div>
              );
            })}
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!shareFor} onOpenChange={(o) => !o && setShareFor(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Share a badge with {shareFor?.name}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto">
            {(badges.data || []).map(b => (
              <button key={b.id} onClick={() => shareBadge({ code: b.code, name: b.name, icon: b.icon })} className="flex flex-col items-center gap-1 p-3 rounded-xl bg-muted/40 hover:bg-muted active:scale-95 transition">
                <span className="text-2xl">{b.icon || '🏅'}</span>
                <span className="text-[10px] font-semibold text-center">{b.name}</span>
              </button>
            ))}
            {(badges.data || []).length === 0 && <p className="text-xs text-muted-foreground col-span-2 text-center py-4">Earn badges first</p>}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewProfile} onOpenChange={(o) => !o && setViewProfile(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader><DialogTitle>Friend profile</DialogTitle></DialogHeader>
          {viewProfile && (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center gap-2 pt-2">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-2xl font-bold overflow-hidden shadow-lg">
                  {viewProfile.avatar_url
                    ? <img src={viewProfile.avatar_url} alt="" className="w-full h-full object-cover" />
                    : label(viewProfile).charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-lg font-bold">{label(viewProfile)}</p>
                  {viewProfile.username && <p className="text-xs text-muted-foreground">@{viewProfile.username}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-muted/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Display name</p>
                  <p className="text-sm font-semibold mt-0.5 truncate">{viewProfile.display_name || '—'}</p>
                </div>
                <div className="rounded-2xl bg-muted/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Username</p>
                  <p className="text-sm font-semibold mt-0.5 truncate">{viewProfile.username ? `@${viewProfile.username}` : '—'}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 h-10 rounded-xl" onClick={() => { setShareFor({ id: viewProfile.user_id, name: label(viewProfile) }); setViewProfile(null); }}>
                  <Award className="w-4 h-4 mr-1" /> Share badge
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground text-center">Contact details are kept private.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DetailPageShell>
  );
}
