import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Navigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';
import { BrandLogo, splashLandscape, splashPortrait } from '@/components/BrandLogo';

const Auth = () => {
  const { user, loading, signIn, signUp } = useAuth();
  const [tab, setTab] = useState<'email' | 'phone'>('email');
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');

  if (loading) {
    return (
      <div className="relative flex items-end justify-center min-h-screen bg-[#F8FAFC] overflow-hidden">
        <img src={splashPortrait} alt="Ledgrly" className="md:hidden absolute inset-0 w-full h-full object-cover object-center" />
        <img src={splashLandscape} alt="Ledgrly" className="hidden md:block absolute inset-0 w-full h-full object-cover object-center" />
        <div className="relative mb-12 animate-spin h-9 w-9 border-4 border-[#065F46] border-t-[#34D399] rounded-full" />
      </div>
    );
  }
  if (user) return <Navigate to="/" replace />;

  const configError = 'Supabase is not configured. Update .env with your VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart npm run dev.';

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) { setError(configError); return; }
    setError(''); setSuccess(''); setSubmitting(true);
    if (isLogin) {
      const { error } = await signIn(email, password);
      if (error) setError(error.message);
    } else {
      const { error } = await signUp(email, password);
      if (error) setError(error.message);
      else setSuccess('Check your email to confirm your account!');
    }
    setSubmitting(false);
  };

  const sendOtp = async () => {
    if (!isSupabaseConfigured) { setError(configError); return; }
    setError(''); setSuccess(''); setSubmitting(true);
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) setError(error.message);
    else { setOtpSent(true); setSuccess('OTP sent to your phone'); }
    setSubmitting(false);
  };
  const verifyOtp = async () => {
    if (!isSupabaseConfigured) { setError(configError); return; }
    setError(''); setSubmitting(true);
    const { error } = await supabase.auth.verifyOtp({ phone, token: otp, type: 'sms' });
    if (error) setError(error.message);
    setSubmitting(false);
  };

  const oauth = async (provider: 'google' | 'apple') => {
    if (!isSupabaseConfigured) { setError(configError); return; }
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    });
    if (error) setError(error.message || `${provider} sign-in failed`);
  };

  return (
    <div className="relative flex items-center justify-center min-h-screen bg-background p-4 overflow-hidden">
      <img src={splashPortrait} alt="" aria-hidden className="md:hidden absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none" />
      <img src={splashLandscape} alt="" aria-hidden className="hidden md:block absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none" />
      <Card className="relative w-full max-w-md shadow-2xl border border-border/50 bg-card/95 backdrop-blur-xl">
        <CardHeader className="text-center space-y-3">
          <BrandLogo className="mx-auto w-16 h-16 rounded-2xl shadow-lg" />
          <CardTitle className="text-2xl font-bold tracking-tight text-foreground">Ledgrly</CardTitle>
          <CardDescription>{isLogin ? 'Sign in to your account' : 'Create a new account'}</CardDescription>
        </CardHeader>
        <CardContent>
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              Supabase is not configured yet. Replace the placeholder values in <code>.env</code> and restart <code>npm run dev</code>.
            </div>
          )}
          <Tabs value={tab} onValueChange={(v) => { setTab(v as 'email' | 'phone'); setError(''); setSuccess(''); setOtpSent(false); }}>
            <TabsList className="grid grid-cols-2 w-full mb-4">
              <TabsTrigger value="email">Email</TabsTrigger>
              <TabsTrigger value="phone">Phone</TabsTrigger>
            </TabsList>

            <TabsContent value="email">
              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                {error && <p className="text-sm text-destructive">{error}</p>}
                {success && <p className="text-sm text-emerald-600">{success}</p>}
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Please wait...' : isLogin ? 'Sign In' : 'Sign Up'}
                </Button>
                {isLogin && (
                  <div className="text-right">
                    <Link to="/auth/forgot" className="text-xs text-primary hover:underline">Forgot password?</Link>
                  </div>
                )}
              </form>
            </TabsContent>

            <TabsContent value="phone">
              <div className="space-y-3">
                <Input type="tel" placeholder="+1 555 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={otpSent} />
                {otpSent && (
                  <Input inputMode="numeric" maxLength={6} placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value)} />
                )}
                {error && <p className="text-sm text-destructive">{error}</p>}
                {success && <p className="text-sm text-emerald-600">{success}</p>}
                {!otpSent ? (
                  <Button onClick={sendOtp} disabled={submitting || !phone} className="w-full">
                    {submitting ? 'Sending…' : 'Send OTP'}
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={verifyOtp} disabled={submitting || otp.length < 4} className="flex-1">
                      {submitting ? 'Verifying…' : 'Verify & Sign In'}
                    </Button>
                    <Button variant="outline" onClick={() => { setOtpSent(false); setOtp(''); }}>Edit</Button>
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
            <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">Or continue with</span></div>
          </div>
          <div className="space-y-2">
            <Button type="button" variant="outline" className="w-full gap-2" onClick={() => oauth('google')}>
              <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              Continue with Google
            </Button>
            <Button type="button" variant="outline" className="w-full gap-2" onClick={() => oauth('apple')}>
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
              Continue with Apple
            </Button>
          </div>
          {tab === 'email' && (
            <p className="text-center text-sm text-muted-foreground mt-4">
              {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
              <button onClick={() => { setIsLogin(!isLogin); setError(''); setSuccess(''); }} className="text-primary font-medium hover:underline">
                {isLogin ? 'Sign Up' : 'Sign In'}
              </button>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Auth;
