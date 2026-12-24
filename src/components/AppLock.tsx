import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Lock, Fingerprint, Delete } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

const PIN_KEY = 'bwm_app_lock_pin';        // v2:<saltHex>:<pbkdf2Hex> (or legacy sha256)
const BIO_KEY = 'bwm_app_lock_bio';        // '1' if biometric enrolled
const UNLOCK_KEY = 'bwm_app_unlocked';     // sessionStorage flag

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return toHex(buf);
}

async function pbkdf2Hash(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations: 100_000, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(bits);
}

async function hashPinV2(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await pbkdf2Hash(pin, salt);
  return `v2:${toHex(salt)}:${derived}`;
}

async function verifyPinAndUpgrade(pin: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith('v2:')) {
    const [, saltHex, hashHex] = stored.split(':');
    if (!saltHex || !hashHex) return false;
    const derived = await pbkdf2Hash(pin, fromHex(saltHex));
    return derived === hashHex;
  }
  const legacyHash = await sha256(pin);
  if (legacyHash === stored) {
    try {
      localStorage.setItem(PIN_KEY, await hashPinV2(pin));
    } catch { /* ignore */ }
    return true;
  }
  return false;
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
    if (await verifyPinAndUpgrade(val, stored)) {
      sessionStorage.setItem(UNLOCK_KEY, '1');
      setUnlocked(true);
    } else {
      setErr('Wrong PIN');
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-gradient-to-br from-[#065F46] via-[#047857] to-[#10B981] overflow-hidden">
      <div className="relative text-center text-white mb-8">
        <BrandLogo className="mx-auto w-16 h-16 rounded-2xl shadow-xl mb-3 border border-white/20" />
        <h1 className="text-2xl font-bold mb-1">Ledgrly Locked</h1>
        <p className="text-sm opacity-85">Enter your 4-digit PIN</p>
      </div>

      <div className="relative flex gap-3 mb-6">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className={`w-4 h-4 rounded-full border-2 border-white ${pin.length > i ? 'bg-white' : 'bg-transparent'}`} />
        ))}
      </div>
      {err && <p className="relative text-[#34D399] text-sm font-medium mb-3">{err}</p>}

      <div className="relative grid grid-cols-3 gap-3 px-6">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => (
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
  localStorage.setItem(PIN_KEY, await hashPinV2(pin));
}
export function disableAppLock() {
  localStorage.removeItem(PIN_KEY);
  localStorage.removeItem(BIO_KEY);
  sessionStorage.removeItem(UNLOCK_KEY);
}
export async function enrollBiometric(userId: string, label: string) {
  if (!window.PublicKeyCredential) throw new Error('Biometric not supported on this device');
  const available = await (PublicKeyCredential as unknown as { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> })
    .isUserVerifyingPlatformAuthenticatorAvailable?.();
  if (!available) throw new Error('No biometric authenticator available');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = new TextEncoder().encode(userId);
  await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Ledgrly' },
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
