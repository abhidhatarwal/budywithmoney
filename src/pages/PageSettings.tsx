import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDownCircle, ArrowRightLeft, ArrowUpCircle, ChevronRight, PiggyBank, Wallet } from 'lucide-react';
import DetailPageShell from '@/components/DetailPageShell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { PAGE_SETTINGS, type PageKey } from '@/lib/pageSettings';
import { toast } from 'sonner';

const PAGE_ICONS = {
  budget: Wallet,
  transactions: ArrowRightLeft,
  savings: PiggyBank,
  incoming: ArrowDownCircle,
  outgoing: ArrowUpCircle,
} satisfies Record<PageKey, typeof Wallet>;

export default function PageSettingsPage() {
  const navigate = useNavigate();
  const { settings, loading, setEnabled } = usePageAccess();
  const [saving, setSaving] = useState<PageKey | null>(null);

  const toggle = async (key: PageKey, value: boolean) => {
    setSaving(key);
    try {
      await setEnabled(key, value);
    } catch (error: any) {
      toast.error(error?.message || 'Could not save page settings');
    } finally {
      setSaving(null);
    }
  };

  return (
    <DetailPageShell title="Pages" closeTo="/menu">
      <div className="overflow-hidden rounded-2xl border border-border/50 bg-card divide-y divide-border/50">
        {PAGE_SETTINGS.map(({ key, label, path }) => {
          const Icon = PAGE_ICONS[key];
          const enabled = settings[key];
          return (
            <div key={key} className="flex min-h-16 items-center gap-3 px-3 py-2.5">
              <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 text-sm font-medium">{label}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Open ${label}`}
                title={`Open ${label}`}
                disabled={!enabled || loading}
                onClick={() => navigate(path)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Switch
                checked={enabled}
                disabled={loading || saving === key}
                aria-label={`${label} enabled`}
                onCheckedChange={(value) => void toggle(key, value)}
              />
            </div>
          );
        })}
      </div>
    </DetailPageShell>
  );
}