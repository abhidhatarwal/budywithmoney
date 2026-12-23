import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import DetailPageShell from '@/components/DetailPageShell';
import { Card, CardContent } from '@/components/ui/card';
import { Award, Users, Clock } from 'lucide-react';

type Profile = { user_id: string; display_name: string | null; username: string | null; avatar_url: string | null; last_active_at: string };
type Friendship = { id: string; requester_id: string; addressee_id: string; status: string };
type SharedBadge = { id: string; from_user_id: string; to_user_id: string; badge_name: string; badge_icon: string | null; badge_code: string; created_at: string };

function relTime(iso: string) {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.floor(d / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const dd = Math.floor(h / 24);
  return `${dd}d ago`;
}

export default function FriendsActivity() {
  const { user } = useAuth();

  const friendships = useQuery({
    queryKey: ['friendships', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('friendships' as any).select('*').eq('status', 'accepted');
      if (error) throw error;
      return ((data || []) as unknown) as Friendship[];
    },
    enabled: !!user,
  });

  const friendIds = useMemo(
    () => (friendships.data || []).map(f => f.requester_id === user?.id ? f.addressee_id : f.requester_id),
    [friendships.data, user?.id],
  );

  const profiles = useQuery({
    queryKey: ['activity_profiles', friendIds.join(',')],
    queryFn: async () => {
      if (friendIds.length === 0) return [] as Profile[];
      const { data, error } = await supabase.rpc('get_profiles_public' as any, { ids: friendIds });
      if (error) throw error;
      return ((data || []) as unknown) as Profile[];
    },
    enabled: friendIds.length > 0,
  });

  const badges = useQuery({
    queryKey: ['activity_badges', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('shared_badges' as any)
        .select('*').eq('to_user_id', user!.id).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return ((data || []) as unknown) as SharedBadge[];
    },
    enabled: !!user,
  });

  const trips = useQuery({
    queryKey: ['activity_trips', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('trips' as any)
        .select('id,name,created_at,created_by').order('created_at', { ascending: false }).limit(20);
      if (error) return [];
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const pmap = new Map((profiles.data || []).map(p => [p.user_id, p]));
  const nameOf = (id: string) => {
    const p = pmap.get(id);
    return p?.display_name || p?.username || 'A friend';
  };

  const feed = useMemo(() => {
    const items: { key: string; when: string; icon: 'badge'|'trip'|'active'; text: string; sub?: string }[] = [];
    (badges.data || []).forEach(b => items.push({
      key: 'b' + b.id, when: b.created_at, icon: 'badge',
      text: `${nameOf(b.from_user_id)} shared a badge with you`,
      sub: `${b.badge_icon || '🏅'} ${b.badge_name}`,
    }));
    (trips.data || []).forEach(t => {
      if (t.created_by && friendIds.includes(t.created_by)) items.push({
        key: 't' + t.id, when: t.created_at, icon: 'trip',
        text: `${nameOf(t.created_by)} created a trip`,
        sub: t.name,
      });
    });
    return items.sort((a, b) => b.when.localeCompare(a.when));
  }, [badges.data, trips.data, friendIds, pmap]);

  return (
    <DetailPageShell title="Friends Activity" closeTo="/friends">
      <Card className="border-0 shadow-sm rounded-3xl">
        <CardContent className="p-3 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground px-1 flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Friends</p>
          {(profiles.data || []).length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No friends yet</p>}
          {(profiles.data || []).map(p => (
            <div key={p.user_id} className="flex items-center gap-2 px-2 py-2 rounded-xl bg-muted/40">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-sm font-bold overflow-hidden">
                {p.avatar_url ? <img src={p.avatar_url} alt="" className="w-full h-full object-cover" /> : (p.display_name || p.username || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{p.display_name || p.username || 'User'}</p>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" /> Active {relTime(p.last_active_at)}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-0 shadow-sm rounded-3xl">
        <CardContent className="p-3 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground px-1">Recent activity</p>
          {feed.length === 0 && <p className="text-xs text-muted-foreground text-center py-6">Nothing yet</p>}
          {feed.map(it => (
            <div key={it.key} className="flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-card border border-border/40">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white ${it.icon === 'badge' ? 'bg-gradient-to-br from-[#065F46] to-[#10B981]' : 'bg-gradient-to-br from-[#10B981] to-[#34D399]'}`}>
                {it.icon === 'badge' ? <Award className="w-4 h-4" /> : <Users className="w-4 h-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{it.text}</p>
                {it.sub && <p className="text-[11px] text-muted-foreground truncate">{it.sub}</p>}
              </div>
              <p className="text-[10px] text-muted-foreground">{relTime(it.when)}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </DetailPageShell>
  );
}
