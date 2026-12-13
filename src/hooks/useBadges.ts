import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface BadgeRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  icon: string | null;
  awarded_by: string;
  created_at: string;
}

export const SYSTEM_BADGES = [
  { code: 'good_budgeter', name: 'Good Budgeter', icon: '🎯', description: 'Spent within budget — great discipline!' },
  { code: 'great_saver', name: 'Great Saver', icon: '💰', description: 'Savings rate ≥ 20% of total budget.' },
  { code: 'super_saver', name: 'Super Saver', icon: '🌟', description: 'Savings rate ≥ 30%. Building serious wealth.' },
  { code: 'investor', name: 'Smart Investor', icon: '📈', description: 'Has active investments. Money working for you!' },
  { code: 'diversified', name: 'Diversified', icon: '🎨', description: '3+ investment types. Smart diversification.' },
  { code: 'emergency_ready', name: 'Emergency Ready', icon: '🛡️', description: 'Has an emergency fund set up.' },
  { code: 'income_tracker', name: 'Income Tracker', icon: '📊', description: 'Actively tracks income sources.' },
  { code: 'frugal', name: 'Frugal Master', icon: '🧘', description: 'Spends less than 70% of income.' },
];

export function useBadges() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['badges', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('badges').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data as BadgeRow[];
    },
    enabled: !!user,
  });

  const award = useMutation({
    mutationFn: async (badge: { code: string; name: string; description?: string; icon?: string; awarded_by?: string }) => {
      if (!user) return;
      // Check existing first to prevent duplicates (unique constraint enforces it too)
      const { data: existing } = await supabase.from('badges').select('id').eq('user_id', user.id).eq('code', badge.code).maybeSingle();
      if (existing) return;
      const { error } = await supabase.from('badges').insert({
        user_id: user.id,
        code: badge.code,
        name: badge.name,
        description: badge.description || null,
        icon: badge.icon || null,
        awarded_by: badge.awarded_by || 'system',
      });
      if (error && !String(error.message).toLowerCase().includes('duplicate') && !String(error.message).toLowerCase().includes('unique')) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['badges'] }),
  });

  const revoke = useMutation({
    mutationFn: async (code: string) => {
      if (!user) return;
      const { error } = await supabase.from('badges').delete().eq('user_id', user.id).eq('code', code);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['badges'] }),
  });

  return { ...query, award, revoke };
}
