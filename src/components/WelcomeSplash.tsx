import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import logo from '@/assets/app-logo.jpeg';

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
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 animate-fade-in overflow-hidden">
      <img
        src={logo}
        alt=""
        aria-hidden
        className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
      />
      <div className="relative text-center text-white px-6 animate-float-up">
        <img src={logo} alt="App logo" className="mx-auto w-24 h-24 rounded-3xl shadow-2xl mb-4 object-cover" />
        <p className="text-xs uppercase tracking-[0.3em] opacity-80 mb-2">Buddy with Money</p>
        <h1 className="text-3xl font-extrabold mb-2">Welcome Buddy</h1>
        {name && <p className="text-xl font-semibold opacity-90">{name}</p>}
      </div>
    </div>
  );
}
