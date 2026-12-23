import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import WheelDatePicker from '@/components/WheelDatePicker';
import { User, Save, Camera, CalendarClock, Phone, Wallet, AtSign, Sparkles, KeyRound, Trash2, CalendarIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

const ProfilePage = () => {
  const { user } = useAuth();
  const nav = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { setSalaryDate: setCycleSalaryDate } = useMonthYear();
  const { isEnabled } = usePageAccess();
  const budgetEnabled = isEnabled('budget');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    username: '', display_name: '', date_of_birth: '', phone: '',
    monthly_salary: '', avatar_url: '', salary_date: '',
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
      if (data) {
        setForm({
          username: data.username || '',
          display_name: data.display_name || '',
          date_of_birth: data.date_of_birth || '',
          phone: data.phone || '',
          monthly_salary: String(data.monthly_salary || ''),
          avatar_url: data.avatar_url || '',
          salary_date: String((data as any).salary_date || ''),
        });
      }
      setLoading(false);
    })();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);

    if (form.username) {
      const { data: existing } = await supabase.from('profiles').select('id').eq('username', form.username).neq('user_id', user.id).maybeSingle();
      if (existing) { toast.error('Username already taken.'); setSaving(false); return; }
    }
    const sd = form.salary_date ? Math.max(1, Math.min(31, Number(form.salary_date))) : null;
    const payload: any = {
      user_id: user.id,
      username: form.username || null,
      display_name: form.display_name || null,
      date_of_birth: form.date_of_birth || null,
      phone: form.phone || null,
      monthly_salary: Number(form.monthly_salary) || 0,
      avatar_url: form.avatar_url || null,
      salary_date: sd,
    };
    const { data: existingProfile } = await supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle();
    if (existingProfile) await supabase.from('profiles').update(payload).eq('user_id', user.id);
    else await supabase.from('profiles').insert(payload);
    setCycleSalaryDate(sd);
    setSaving(false);
    toast.success('Profile saved!');
  };

  const handleAvatarUpload = async (file: File) => {
    if (!user) return;
    const path = `${user.id}/avatar_${Date.now()}.${file.name.split('.').pop()}`;
    const { error } = await supabase.storage.from('receipts').upload(path, file);
    if (!error) {
      const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (data?.signedUrl) setForm(f => ({ ...f, avatar_url: data.signedUrl }));
    }
  };

  const age = form.date_of_birth ? Math.floor((Date.now() - new Date(form.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) : null;

  if (loading) return <div className="flex justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;

  const initials = (form.display_name || user?.email || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-background pb-24 -mx-4 -my-4">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-md mx-auto flex items-center justify-between px-3 py-3">
          <button onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition flex items-center gap-1 text-sm">
            <span aria-hidden>←</span> Back
          </button>
          <h1 className="text-base font-semibold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Profile</h1>
          <button onClick={() => nav('/menu')} className="p-2 -mr-2 rounded-full hover:bg-muted/60 active:scale-90 transition text-sm">✕</button>
        </div>
      </div>
    <div className="space-y-5 max-w-md mx-auto animate-float-up px-4 pt-4">
      {/* Hero card */}
      <div className="relative overflow-hidden rounded-3xl shadow-xl">
        <div className="absolute inset-0 bg-gradient-to-br from-[#065F46] via-[#047857] to-[#10B981]" />
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-[#34D399]/25 rounded-full blur-3xl" />
        <div className="relative p-6 flex flex-col items-center text-white">
          <div className="relative">
            {form.avatar_url ? (
              <img src={form.avatar_url} alt="Avatar" className="w-24 h-24 rounded-full object-cover ring-4 ring-white/40 shadow-2xl" />
            ) : (
              <div className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center ring-4 ring-white/40 shadow-2xl">
                <span className="text-2xl font-bold">{initials}</span>
              </div>
            )}
            <label className="absolute bottom-0 right-0 bg-white text-[#065F46] rounded-full p-2 cursor-pointer hover:scale-110 active:scale-95 transition-all duration-300 shadow-lg">
              <Camera className="w-4 h-4" />
              <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && handleAvatarUpload(e.target.files[0])} />
            </label>
          </div>
          <p className="mt-3 text-lg font-bold">{form.display_name || 'Welcome!'}</p>
          <p className="text-xs text-white/80">{user?.email}</p>
          {budgetEnabled && form.salary_date && (
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-medium">
              <Sparkles className="w-3 h-3" /> Salary cycle starts on the {form.salary_date}th
            </div>
          )}
        </div>
      </div>

      <Card className="border-0 shadow-md bg-gradient-to-br from-card via-card to-[#10B981]/10 dark:to-[#065F46]/15 rounded-3xl">
        <CardContent className="p-5 space-y-4">
          <Field icon={AtSign} label="Username" hint="Lowercase letters, numbers, dots & underscores">
            <Input value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '') }))} placeholder="unique_username" className="rounded-xl" />
          </Field>

          <Field icon={User} label="Full Name">
            <Input value={form.display_name} onChange={e => setForm(f => ({ ...f, display_name: e.target.value }))} placeholder="Your name" className="rounded-xl" />
          </Field>

          <div className="grid grid-cols-2 gap-3 min-w-0">
            <Field label="Date of Birth">
              <DobButton value={form.date_of_birth} onChange={(v) => setForm(f => ({ ...f, date_of_birth: v }))} />
            </Field>
            <Field label="Age">
              <Input value={age !== null ? `${age} yrs` : ''} readOnly className="bg-muted/40 rounded-xl w-full h-10" />
            </Field>
          </div>

          <Field icon={Phone} label="Phone Number">
            <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="+91 98765 43210" className="rounded-xl" />
          </Field>

          {budgetEnabled && (
            <>
              <Field icon={Wallet} label="Monthly Salary">
                <Input type="number" inputMode="decimal" value={form.monthly_salary} onChange={e => setForm(f => ({ ...f, monthly_salary: e.target.value }))} placeholder="0" className="rounded-xl" />
              </Field>

              <Field icon={CalendarClock} label="Salary Date (Day of Month)" hint="Used as your monthly budget cycle start">
                <Input type="number" inputMode="numeric" min="1" max="31" value={form.salary_date} onChange={e => setForm(f => ({ ...f, salary_date: e.target.value }))} placeholder="e.g. 1, 7, 25" className="rounded-xl" />
              </Field>
            </>
          )}

          <Button onClick={handleSave} disabled={saving} className="w-full h-12 gap-2 rounded-2xl text-base font-semibold bg-gradient-to-r from-[#065F46] to-[#10B981] text-white hover:opacity-90 shadow-lg transition-all duration-300 active:scale-95">
            <Save className="w-5 h-5" />
            {saving ? 'Saving...' : 'Save Profile'}
          </Button>
        </CardContent>
      </Card>

      {/* Account actions */}
      <Card className="border-0 shadow-md rounded-3xl">
        <CardContent className="p-5 space-y-3">
          <Button
            variant="outline"
            className="w-full h-12 gap-2 rounded-2xl"
            onClick={async () => {
              if (!user?.email) return;
              const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
                redirectTo: `${window.location.origin}/auth/reset`,
              });
              if (error) toast.error(error.message);
              else {
                toast.success('OTP sent to your email');
                nav(`/auth/reset?email=${encodeURIComponent(user.email)}`);
              }
            }}
          >
            <KeyRound className="w-4 h-4" /> Reset Password
          </Button>
        </CardContent>
      </Card>

      {/* Danger zone */}
      <Card className="border-destructive/30 shadow-md rounded-3xl">
        <CardContent className="p-5 space-y-3">
          <p className="text-xs font-semibold text-destructive uppercase tracking-wide">Danger Zone</p>
          {!confirmDelete ? (
            <Button variant="destructive" className="w-full h-12 gap-2 rounded-2xl" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="w-4 h-4" /> Delete Account
            </Button>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                This permanently deletes ALL your data and the account itself. You can sign up again with the same email afterward. This cannot be undone.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="rounded-xl" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</Button>
                <Button
                  variant="destructive"
                  className="rounded-xl"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    const { error } = await supabase.functions.invoke('delete-account');
                    if (error) { toast.error(error.message); setDeleting(false); return; }
                    await supabase.auth.signOut();
                    toast.success('Account deleted');
                    nav('/auth', { replace: true });
                  }}
                >
                  {deleting ? 'Deleting...' : 'Yes, delete forever'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
    </div>
  );
};

function Field({ icon: Icon, label, hint, children }: { icon?: any; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />} {label}
      </label>
      {children}
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function DobButton({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)} className={cn("w-full justify-start text-left font-normal rounded-xl h-10 px-3", !value && "text-muted-foreground")}>
        <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
        <span className="truncate">{value ? format(new Date(value), 'd MMM yyyy') : 'Pick date'}</span>
      </Button>
      <WheelDatePicker open={open} onOpenChange={setOpen} value={value} onChange={onChange} fromYear={1920} toYear={new Date().getFullYear()} title="Date of Birth" />
    </>
  );
}

export default ProfilePage;
