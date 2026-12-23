import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Fingerprint, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { setAppLockPin, disableAppLock, isAppLockEnabled, enrollBiometric, isBiometricEnrolled } from '@/components/AppLock';

export default function AppLockDialog({ open, onOpenChange, userId }: { open: boolean; onOpenChange: (o: boolean) => void; userId: string }) {
  const [enabled, setEnabled] = useState(isAppLockEnabled());
  const [bio, setBio] = useState(isBiometricEnrolled());
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');

  const save = async () => {
    if (!enabled) {
      disableAppLock();
      setBio(false);
      toast.success('App lock disabled');
      onOpenChange(false);
      return;
    }
    if (!isAppLockEnabled() || pin) {
      if (!/^\d{4}$/.test(pin)) return toast.error('PIN must be 4 digits');
      if (pin !== confirm) return toast.error('PINs do not match');
      try { await setAppLockPin(pin); } catch (e: any) { return toast.error(e.message); }
    }
    toast.success('App lock enabled');
    onOpenChange(false);
  };

  const toggleBio = async (v: boolean) => {
    if (!v) {
      try { localStorage.removeItem('bwm_app_lock_bio'); } catch { /* ignore */ }
      setBio(false); return;
    }
    try { await enrollBiometric(userId, 'Ledgrly unlock'); setBio(true); toast.success('Biometric enrolled'); }
    catch (e: any) { toast.error(e.message || 'Biometric setup failed'); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Lock className="w-5 h-5" /> App Lock</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Enable PIN lock</span>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>
          {enabled && (
            <div className="space-y-2">
              <Input inputMode="numeric" maxLength={4} type="password" placeholder={isAppLockEnabled() ? 'New PIN (leave blank to keep)' : 'New 4-digit PIN'} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} />
              {pin && <Input inputMode="numeric" maxLength={4} type="password" placeholder="Confirm PIN" value={confirm} onChange={e => setConfirm(e.target.value.replace(/\D/g, ''))} />}
              <div className="flex items-center justify-between pt-2 border-t border-border/50">
                <span className="text-sm font-medium flex items-center gap-2"><Fingerprint className="w-4 h-4" /> Biometric / Face ID</span>
                <Switch checked={bio} onCheckedChange={toggleBio} />
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
