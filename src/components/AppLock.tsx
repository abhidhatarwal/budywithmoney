import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Lock, Fingerprint, Delete } from 'lucide-react';
import logo from '@/assets/app-logo.jpeg';

const PIN_KEY = 'bwm_app_lock_pin';        // SHA-256 hex of PIN
const BIO_KEY = 'bwm_app_lock_bio';        // '1' if biometric enrolled
const UNLOCK_KEY = 'bwm_app_unlocked';     // sessionStorage flag

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function isAppLockEnabled() {
  try { return !!localStorage.getItem(PIN_KEY); } catch { return false; }
}

export default function AppLock({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const enabled = isAppLockEnabled();
  const [unlocked, setUnlocked] = useState(() => {
    if (!enabled) return true;
    try { return sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch { return false; }
  });
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const bioEnrolled = (() => { try { return localStorage.getItem(BIO_KEY) === '1'; } catch { return false; } })();

  const tryBiometric = useCallback(async () => {
    if (!bioEnrolled || !window.PublicKeyCredential) return;
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      await navigator.credentials.get({
        publicKey: {
          challenge,
          timeout: 60000,
          userVerification: 'required',
          allowCredentials: [],
        },
      });
      sessionStorage.setItem(UNLOCK_KEY, '1');
      setUnlocked(true);
    } catch {
      // fall back silently
    }
  }, [bioEnrolled]);

  useEffect(() => {
    if (!enabled || unlocked || !user) return;
    tryBiometric();
  }, [enabled, unlocked, user, tryBiometric]);

  // Re-lock when tab returns from background
  useEffect(() => {
    if (!enabled) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        try { sessionStorage.removeItem(UNLOCK_KEY); } catch { /* ignore */ }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [enabled]);

  if (!user || !enabled || unlocked) return <>{children}</>;

  const press = (d: string) => {
    setErr('');
    if (d === 'back') { setPin(p => p.slice(0, -1)); return; }
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) submit(next);
  };

  const submit = async (val: string) => {
    const stored = localStorage.getItem(PIN_KEY) || '';
    const hash = await sha256(val);
    if (hash === stored) {
      sessionStorage.setItem(UNLOCK_KEY, '1');
      setUnlocked(true);
    } else {
      setErr('Wrong PIN');
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 overflow-hidden">
      <img src={logo} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover opacity-15" />
      <div className="relative text-center text-white mb-8">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center mb-3">
          <Lock className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold mb-1">App Locked</h1>
        <p className="text-sm opacity-80">Enter your 4-digit PIN</p>
      </div>

      <div className="relative flex gap-3 mb-6">
        {[0,1,2,3].map(i => (
          <div key={i} className={`w-4 h-4 rounded-full border-2 border-white ${pin.length > i ? 'bg-white' : 'bg-transparent'}`} />
        ))}
      </div>
      {err && <p className="relative text-rose-200 text-sm mb-3">{err}</p>}

      <div className="relative grid grid-cols-3 gap-3 px-6">
        {['1','2','3','4','5','6','7','8','9'].map(n => (
          <button key={n} onClick={() => press(n)} className="w-16 h-16 rounded-full bg-white/15 backdrop-blur text-white text-2xl font-semibold active:bg-white/30 transition">{n}</button>
        ))}
        <button onClick={tryBiometric} className="w-16 h-16 rounded-full bg-white/10 backdrop-blur text-white flex items-center justify-center active:bg-white/30 disabled:opacity-30" disabled={!bioEnrolled}>
          <Fingerprint className="w-7 h-7" />
        </button>
        <button onClick={() => press('0')} className="w-16 h-16 rounded-full bg-white/15 backdrop-blur text-white text-2xl font-semibold active:bg-white/30">0</button>
        <button onClick={() => press('back')} className="w-16 h-16 rounded-full bg-white/10 backdrop-blur text-white flex items-center justify-center active:bg-white/30"><Delete className="w-6 h-6" /></button>
      </div>
    </div>
  );
}

// Helpers for the settings UI
export async function setAppLockPin(pin: string) {
  if (!/^\d{4}$/.test(pin)) throw new Error('PIN must be 4 digits');
  const hash = await sha256(pin);
  localStorage.setItem(PIN_KEY, hash);
}
export function disableAppLock() {
  localStorage.removeItem(PIN_KEY);
  localStorage.removeItem(BIO_KEY);
  sessionStorage.removeItem(UNLOCK_KEY);
}
export async function enrollBiometric(userId: string, label: string) {
  if (!window.PublicKeyCredential) throw new Error('Biometric not supported on this device');
  const available = await (PublicKeyCredential as any).isUserVerifyingPlatformAuthenticatorAvailable?.();
  if (!available) throw new Error('No biometric authenticator available');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = new TextEncoder().encode(userId);
  await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Buddy with Money' },
      user: { id: userIdBytes, name: label, displayName: label },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000,
      attestation: 'none',
    },
  });
  localStorage.setItem(BIO_KEY, '1');
}
export function isBiometricEnrolled() {
  try { return localStorage.getItem(BIO_KEY) === '1'; } catch { return false; }
}
