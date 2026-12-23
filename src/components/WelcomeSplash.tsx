import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { splashLandscape, splashPortrait } from '@/components/BrandLogo';

const SESSION_KEY = 'bwm_welcome_shown';

export default function WelcomeSplash() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(() => {
    try { return sessionStorage.getItem(SESSION_KEY) !== '1'; } catch { return true; }
  });
  const [name, setName] = useState<string>('');

  useEffect(() => {
    if (!visible || !user) return;
    (async () => {
      const { data } = await supabase.from('profiles').select('display_name, username').eq('user_id', user.id).maybeSingle();
      setName(data?.display_name || data?.username || (user.email?.split('@')[0] ?? ''));
      supabase.rpc('touch_profile_activity' as any).then(() => { /* fire and forget */ });
    })();
    const t = setTimeout(() => {
      setVisible(false);
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
    }, 1800);
    return () => clearTimeout(t);
  }, [visible, user]);

  if (!visible || !user) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#F8FAFC] animate-fade-in overflow-hidden">
      <img
        src={splashPortrait}
        alt="Ledgrly"
        className="md:hidden absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
      />
      <img
        src={splashLandscape}
        alt="Ledgrly"
        className="hidden md:block absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
      />
      {name && (
        <div
          className="relative mb-10 px-6 py-2.5 rounded-full bg-[#065F46]/90 backdrop-blur-md text-[#F8FAFC] shadow-lg animate-float-up"
          style={{ marginBottom: 'calc(env(safe-area-inset-bottom) + 2.5rem)' }}
        >
          <p className="text-sm font-semibold tracking-wide">Welcome, {name}</p>
        </div>
      )}
    </div>
  );
}
