import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DetailPageShell from '@/components/DetailPageShell';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency, CURRENCIES } from '@/contexts/CurrencyContext';
import { useTheme } from '@/hooks/useTheme';
import {
  User, Award, Globe, Moon, Sun, Heart, Trash2, LogOut, FileSpreadsheet, FileText, ChevronRight, ShieldAlert, Palette, Users, Lock, FlaskConical, Undo2, LayoutGrid,
} from 'lucide-react';
import AppLockDialog from '@/components/AppLockDialog';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Switch } from '@/components/ui/switch';
import ClearDataDialog from '@/components/ClearDataDialog';
import BadgesDialog, { type BadgeDef } from '@/components/BadgesDialog';
import { useBadges, SYSTEM_BADGES } from '@/hooks/useBadges';
import { useSalaryBudget, useIncoming, useOutgoing, useTransactions, useActualByCategory } from '@/hooks/useBudgetData';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useAllSavings } from '@/hooks/useSavings';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { useNetWorthSummary } from '@/hooks/useNetWorth';
import { savingsByType } from '@/lib/netWorth';
import { useCustomLedgers, isEmiLedger } from '@/hooks/useCustomLedgers';
import { getFlag } from '@/lib/ledgerMonthFlags';
import { useBetaFeatures } from '@/contexts/BetaFeaturesContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { calculateDashboardTotals } from '@/lib/pageSettings';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

function Row({ icon: Icon, label, onClick, right, danger }: any) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-card hover:bg-muted/60 active:scale-[0.98] transition border border-border/40 ${danger ? 'text-destructive' : 'text-foreground'}`}
    >
      <Icon className="w-5 h-5 shrink-0" />
      <span className="flex-1 text-left font-medium text-sm">{label}</span>
      {right ?? <ChevronRight className="w-4 h-4 text-muted-foreground" />}
    </button>
  );
}

function MenuSection({ title, danger, children }: { title: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <p className={`px-1 text-[11px] font-semibold uppercase tracking-wider ${danger ? 'text-destructive/80' : 'text-muted-foreground'}`}>
        {title}
      </p>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export default function MenuPage() {
  const nav = useNavigate();
  const { signOut, user } = useAuth();
  const { currency, setCurrencyCode, formatAmount } = useCurrency();
  const { theme, toggleTheme } = useTheme();
  const [clearOpen, setClearOpen] = useState(false);
  const [badgesOpen, setBadgesOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const badgesHook = useBadges();
  const { features } = useBetaFeatures();
  const { settings: pageSettings, isEnabled } = usePageAccess();

  const { month, year, useCycle, salaryDate, cycleStart, cycleEnd } = useMonthYear();
  const budget = useSalaryBudget(month, year);
  const incoming = useIncoming(month, year);
  const outgoing = useOutgoing(month, year);
  const transactions = useTransactions(month, year, useCycle && salaryDate ? cycleStart : undefined, useCycle && salaryDate ? cycleEnd : undefined);
  const inLedgers = useCustomLedgers('in');
  const outLedgers = useCustomLedgers('out');
  const actualMap = useActualByCategory(transactions.data);
  const allSavings = useAllSavings();
  const { project } = useCurrentValue();
  const { filterVisible } = useInvestmentPrefs();
  const netWorthSummary = useNetWorthSummary();

  const exportNow = async (kind: 'excel' | 'pdf') => {
    const all = [...(inLedgers.data || []), ...(outLedgers.data || [])];
    const { data: entries } = await supabase.from('ledger_entries' as any).select('*');
    const winStart = useCycle && salaryDate ? cycleStart : new Date(year, month - 1, 1);
    const winEnd = useCycle && salaryDate ? cycleEnd : new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
    const inWindow = (d: string) => {
      const dt = new Date(d);
      return dt >= winStart && dt < winEnd;
    };
    const ledgerDetail = all
      .filter(l => (l.side === 'in' ? isEnabled('incoming') : isEnabled('outgoing')) && !getFlag('removed', l.id, year, month))
      .map(l => {
        const emi = isEmiLedger(l.name);
        const hiddenOrSettled = getFlag('hidden', l.id, year, month) || getFlag('settled', l.id, year, month);
        const ledgerEntries = ((entries as any[]) || []).filter(e => e.custom_ledger_id === l.id);
        return {
          ledger: l.name,
          side: l.side as 'in' | 'out',
          isEmi: emi,
          // EMI ledger is recurring → include all entries; others → window only
          entries: hiddenOrSettled ? [] : (emi ? ledgerEntries : ledgerEntries.filter(e => inWindow(e.date))),
        };
      });

    // Match dashboard totals: base rows + open custom-ledger entries in window (EMI excluded)
    let customIn = 0, customOut = 0;
    for (const l of ledgerDetail) {
      if (l.isEmi) continue;
      const open = l.entries.reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);
      if (l.side === 'in') customIn += open; else customOut += open;
    }
    const exportBudget = isEnabled('budget') ? (budget.data || []) : [];
    const exportIncoming = isEnabled('incoming') ? (incoming.data || []) : [];
    const exportOutgoing = isEnabled('outgoing') ? (outgoing.data || []) : [];
    const exportTransactions = isEnabled('transactions') ? (transactions.data || []) : [];
    const exportActualMap = isEnabled('transactions') ? actualMap : {};

    const computed = calculateDashboardTotals(pageSettings, {
      incoming: exportIncoming.reduce((s, r) => s + Number(r.amount), 0) + customIn,
      outgoing: exportOutgoing.reduce((s, r) => s + Number(r.amount), 0) + customOut,
      planned: exportBudget.reduce((s, r) => s + Number(r.planned), 0),
      spent: Object.values(exportActualMap).reduce((s, v) => s + v, 0),
    });
    const savingsEnabled = isEnabled('savings');
    const visibleSavings = savingsEnabled ? filterVisible(allSavings.data || []) : [];
    const curByCat = savingsByType(visibleSavings, (amt, m, y, t) => project(amt, m, y, t));
    const origByCat = savingsByType(visibleSavings, (amt) => amt);
    const investmentCategories = Object.entries(curByCat)
      .map(([type, total]) => ({
        type,
        total,
        original: origByCat[type] ?? total,
      }))
      .sort((a, b) => b.total - a.total);
    const totalInvestments = investmentCategories.reduce((s, c) => s + c.total, 0);

    const totals = {
      totalIncoming: computed.incoming,
      totalOutgoing: computed.outgoing,
      totalPlanned: computed.planned,
      totalActual: computed.spent,
      totalInvestments: savingsEnabled ? totalInvestments : undefined,
      netWorth: savingsEnabled
        ? { assets: netWorthSummary.assets, liabilities: netWorthSummary.liabilities, net: netWorthSummary.net }
        : undefined,
      investmentCategories: savingsEnabled ? investmentCategories : undefined,
      formatAmount,
    };

    const { exportAllToExcel, exportAllToPDF } = await import('@/lib/exportToExcel');
    if (kind === 'excel') exportAllToExcel(exportBudget, exportIncoming, exportOutgoing, exportTransactions, exportActualMap, ledgerDetail, totals);
    else exportAllToPDF(exportBudget, exportIncoming, exportOutgoing, exportTransactions, exportActualMap, ledgerDetail, totals);
  };

  const earnedRows = badgesHook.data || [];
  const earnedMap = new Map(earnedRows.map(b => [b.code, b]));
  const systemDefs: BadgeDef[] = SYSTEM_BADGES.map(def => {
    const row = earnedMap.get(def.code);
    return { id: def.code, label: `${def.icon} ${def.name}`, desc: def.description, detail: def.description, earned: !!row, icon: def.icon, name: def.name };
  });
  const aiOnly: BadgeDef[] = earnedRows.filter(r => !SYSTEM_BADGES.some(s => s.code === r.code)).map(r => ({
    id: r.code, label: `${r.icon || '🏅'} ${r.name}`, desc: r.description || '', detail: r.description || '', earned: true, icon: r.icon || '🏅', name: r.name,
  }));

  const deleteAccount = async () => {
    setDeletingAccount(true);
    try {
      const { error } = await supabase.functions.invoke('delete-account');
      if (error) { toast.error('Failed to delete account'); return; }
      toast.success('Account deleted');
      await signOut();
    } finally {
      setDeletingAccount(false);
      setConfirmDeleteAccount(false);
    }
  };

  return (
    <DetailPageShell title="Menu" closeTo="/">
      <div className="space-y-5">
        <MenuSection title="Account">
          <Row icon={User} label="Profile" onClick={() => nav('/profile')} />
          {features.friends && <Row icon={Users} label="Friends" onClick={() => nav('/friends')} />}
          <Row icon={Award} label="Badges" onClick={() => setBadgesOpen(true)} />
        </MenuSection>

        <MenuSection title="Preferences">
          <Row icon={LayoutGrid} label="Pages" onClick={() => nav('/menu/pages')} />
          <Row icon={Globe} label={`Currency (${currency.code})`} onClick={() => setCurrencyOpen(v => !v)} />
          {currencyOpen && (
            <div className="grid grid-cols-2 gap-2 px-1">
              {CURRENCIES.map(c => (
                <button key={c.code} onClick={() => { setCurrencyCode(c.code); setCurrencyOpen(false); }}
                  className={`px-3 py-2 rounded-xl text-xs border ${c.code === currency.code ? 'bg-primary/10 border-primary/40' : 'border-border/40 hover:bg-muted/60'}`}>
                  <span className="font-semibold mr-1">{c.symbol}</span>{c.code}
                </button>
              ))}
            </div>
          )}
          <Row icon={Palette} label="Appearance" onClick={() => nav('/menu/appearance')} />
          <Row icon={FlaskConical} label="Beta Features" onClick={() => nav('/menu/beta')} />
          <Row icon={Lock} label="App Lock" onClick={() => setLockOpen(true)} />
          <div className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-card border border-border/40">
            {theme === 'dark' ? <Sun className="w-5 h-5 shrink-0" /> : <Moon className="w-5 h-5 shrink-0" />}
            <span className="flex-1 text-left font-medium text-sm">Dark Mode</span>
            <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} />
          </div>
        </MenuSection>

        <MenuSection title="Tools & Data">
          <Row icon={Undo2} label="Undo Actions" onClick={() => nav('/menu/undo')} />
          <Row icon={FileSpreadsheet} label="Export to Excel" onClick={() => exportNow('excel')} />
          <Row icon={FileText} label="Export to PDF" onClick={() => exportNow('pdf')} />
          <Row icon={Heart} label="Founder" onClick={() => nav('/founder')} />
        </MenuSection>

        <MenuSection title="Danger Zone" danger>
          <Row icon={Trash2} label="Clear Data" onClick={() => setClearOpen(true)} danger />
          <Row icon={ShieldAlert} label="Delete Account" onClick={() => setConfirmDeleteAccount(true)} danger />
          <Row icon={LogOut} label="Logout" onClick={signOut} danger />
        </MenuSection>
      </div>

      <ClearDataDialog open={clearOpen} onOpenChange={setClearOpen} />
      <ConfirmDialog
        open={confirmDeleteAccount}
        onOpenChange={setConfirmDeleteAccount}
        title="Permanently delete account?"
        description="This permanently removes your Ledgrly account and all cloud financial data. This cannot be undone."
        confirmLabel="Delete Account"
        busy={deletingAccount}
        onConfirm={deleteAccount}
      />
      <BadgesDialog open={badgesOpen} onOpenChange={setBadgesOpen} badges={[...systemDefs, ...aiOnly]} />
      {user && <AppLockDialog open={lockOpen} onOpenChange={setLockOpen} userId={user.id} />}
    </DetailPageShell>
  );
}
