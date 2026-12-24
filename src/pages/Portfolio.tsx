import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useAllSavings, collectSavingsTypes } from '@/hooks/useSavings';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import CurrentValueDropdown from '@/components/CurrentValueDropdown';
import DonutChartBody from '@/components/DonutChartBody';
import { ArrowLeft, Briefcase, FileDown, EyeOff, Plus, ChevronDown, ChevronUp } from 'lucide-react';
import {
  Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area, CartesianGrid,
} from 'recharts';


const COLORS = ['#065F46', '#10B981', '#34D399', '#0D9488', '#14B8A6', '#059669', '#047857', '#6EE7B7'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Scope = 'this' | 'all';

export default function Portfolio() {
  const nav = useNavigate();
  const { month, year, label } = useMonthYear();
  const { formatAmount, symbol } = useCurrency();
  const { data: allSavings } = useAllSavings();
  const [scope, setScope] = useState<Scope>('all');
  const [chartTab, setChartTab] = useState<'types' | 'holdings' | 'trend' | 'bar'>('types');
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const { project, isAnyOn } = useCurrentValue();
  const { isHidden, isInTrend, setHidden, setInTrend, filterVisible, filterTrend } = useInvestmentPrefs();
  const val = (s: { amount_invested: number | string; month: number; year: number; type: string }) =>
    project(Number(s.amount_invested), s.month, s.year, s.type);
  const raw = (s: { amount_invested: number | string }) => Number(s.amount_invested);

  const allEntries = useMemo(() => allSavings || [], [allSavings]);
  const visibleAllEntries = useMemo(() => filterVisible(allEntries), [filterVisible, allEntries]);
  const rawScoped = useMemo(
    () => (scope === 'this' ? allEntries.filter(s => s.month === month && s.year === year) : allEntries),
    [allEntries, scope, month, year],
  );
  const scoped = useMemo(() => filterVisible(rawScoped), [filterVisible, rawScoped]);

  const cvTypes = useMemo(() => {
    const visibleTypes = collectSavingsTypes(visibleAllEntries);
    if (!isHidden('Emergency Fund')) visibleTypes.push('Emergency Fund');
    return visibleTypes;
  }, [visibleAllEntries, isHidden]);
  const cvOn = isAnyOn(cvTypes);
  const heroLabel = `${scope === 'all' ? 'All-Time Invested' : `Invested in ${label}`}${cvOn ? ' · Current Value' : ''}`;

  const origTotal = scoped.reduce((s, r) => s + raw(r), 0);
  const total = scoped.reduce((s, r) => s + val(r), 0);
  const efScoped = useMemo(() => scoped.filter(s => s.type === 'Emergency Fund'), [scoped]);
  const efTotal = efScoped.reduce((s, r) => s + project(Number(r.amount_invested), r.month, r.year, r.type), 0);
  const efOrigTotal = efScoped.reduce((s, r) => s + raw(r), 0);

  // Category cards include hidden categories so users can tap to unhide them,
  // while all portfolio totals & charts strictly exclude hidden categories.
  const allByType: Record<string, { current: number; orig: number }> = {};
  rawScoped.forEach(s => {
    const entry = allByType[s.type] ?? { current: 0, orig: 0 };
    entry.current += val(s);
    entry.orig += raw(s);
    allByType[s.type] = entry;
  });
  const categoryCards = Object.entries(allByType).sort((a, b) => {
    const ha = isHidden(a[0]) ? 1 : 0;
    const hb = isHidden(b[0]) ? 1 : 0;
    if (ha !== hb) return ha - hb;
    return b[1].current - a[1].current;
  });

  // Aggregations (visible categories only)
  const byType: Record<string, number> = {};
  scoped.forEach(s => { byType[s.type] = (byType[s.type] || 0) + val(s); });
  const byName: Record<string, number> = {};
  scoped.forEach(s => { byName[s.name] = (byName[s.name] || 0) + val(s); });

  const pieByType = Object.entries(byType).filter(([, v]) => v !== 0).map(([name, value]) => ({ name, value }));
  const pieByName = Object.entries(byName).filter(([, v]) => v !== 0).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);

  // Past months table (visible categories)
  const byMonth = useMemo(() => {
    const m: Record<string, { k: string; year: number; month: number; total: number; orig: number }> = {};
    visibleAllEntries.forEach(s => {
      const k = `${s.year}-${String(s.month).padStart(2, '0')}`;
      if (!m[k]) m[k] = { k, year: s.year, month: s.month, total: 0, orig: 0 };
      const amt = Number(s.amount_invested);
      m[k].total += project(amt, s.month, s.year, s.type);
      m[k].orig += amt;
    });
    return Object.values(m).sort((a, b) => (a.year - b.year) || (a.month - b.month));
  }, [visibleAllEntries, project]);

  // Monthly trend chart (excludes hidden categories + Emergency Fund & Lended Loan by default)
  const trendEntries = useMemo(() => filterTrend(allEntries), [filterTrend, allEntries]);
  const trendByMonth = useMemo(() => {
    const m: Record<string, { k: string; year: number; month: number; total: number; orig: number }> = {};
    trendEntries.forEach(s => {
      const k = `${s.year}-${String(s.month).padStart(2, '0')}`;
      if (!m[k]) m[k] = { k, year: s.year, month: s.month, total: 0, orig: 0 };
      const amt = Number(s.amount_invested);
      m[k].total += project(amt, s.month, s.year, s.type);
      m[k].orig += amt;
    });
    return Object.values(m).sort((a, b) => (a.year - b.year) || (a.month - b.month));
  }, [trendEntries, project]);

  const lineData = trendByMonth.map(r => ({
    label: `${MONTHS[r.month - 1]} ${String(r.year).slice(-2)}`,
    Invested: Number(r.total.toFixed(2)),
    Original: Number(r.orig.toFixed(2)),
  }));

  const selectedEntries = useMemo(
    () => (selectedCategory ? rawScoped.filter(s => s.type === selectedCategory) : []),
    [rawScoped, selectedCategory],
  );
  const selectedHoldings = useMemo(() => {
    const map = new Map<string, { name: string; total: number; orig: number }>();
    selectedEntries.forEach(s => {
      const cur = map.get(s.name) ?? { name: s.name, total: 0, orig: 0 };
      cur.total += project(Number(s.amount_invested), s.month, s.year, s.type);
      cur.orig += Number(s.amount_invested);
      map.set(s.name, cur);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [selectedEntries, project]);
  const selectedTotal = selectedHoldings.reduce((s, h) => s + h.total, 0);
  const selectedOrigTotal = selectedHoldings.reduce((s, h) => s + h.orig, 0);

  const [reportBusy, setReportBusy] = useState(false);
  const downloadReport = async () => {
    if (reportBusy) return;
    setReportBusy(true);
    try {
      const typeMap = new Map<string, { type: string; count: number; original: number; current: number }>();
      const holdingMap = new Map<string, { name: string; type: string; count: number; original: number; current: number }>();
      const reportMonthMap = new Map<string, { year: number; month: number; label: string; total: number; orig: number; count: number }>();

      scoped.forEach(s => {
        const origVal = raw(s);
        const currVal = val(s);

        const t = typeMap.get(s.type) ?? { type: s.type, count: 0, original: 0, current: 0 };
        t.count += 1;
        t.original += origVal;
        t.current += currVal;
        typeMap.set(s.type, t);

        const hk = `${s.name}__${s.type}`;
        const h = holdingMap.get(hk) ?? { name: s.name, type: s.type, count: 0, original: 0, current: 0 };
        h.count += 1;
        h.original += origVal;
        h.current += currVal;
        holdingMap.set(hk, h);

        const mk = `${s.year}-${String(s.month).padStart(2, '0')}`;
        const m = reportMonthMap.get(mk) ?? {
          year: s.year,
          month: s.month,
          label: `${MONTHS[s.month - 1]} ${String(s.year).slice(-2)}`,
          total: 0,
          orig: 0,
          count: 0,
        };
        m.total += currVal;
        m.orig += origVal;
        m.count += 1;
        reportMonthMap.set(mk, m);
      });

      const byTypeRows = [...typeMap.values()].sort((a, b) => b.current - a.current);
      const allHoldings = [...holdingMap.values()].sort((a, b) => b.current - a.current);
      const reportMonths = [...reportMonthMap.values()]
        .sort((a, b) => (a.year - b.year) || (a.month - b.month))
        .map(({ label: mLabel, total: mTotal, orig, count }) => ({ label: mLabel, total: mTotal, orig, count }));

      const { exportPortfolioReport } = await import('@/lib/portfolioReport');
      await exportPortfolioReport({
        periodLabel: scope === 'all' ? 'All Time' : label,
        cvOn,
        total,
        originalTotal: origTotal,
        topTypeName: byTypeRows[0]?.type ?? '—',
        holdingsCount: new Set(scoped.map(s => s.type)).size,
        pieByType,
        pieByName,
        lineData,
        byMonth: reportMonths,
        byTypeRows,
        allHoldings,
        formatAmount,
        symbol,
        emergencyFundSummary: efScoped.length > 0
          ? { total: efTotal, originalTotal: efOrigTotal, count: efScoped.length }
          : undefined,
      });
    } finally {
      setReportBusy(false);
    }
  };

  const heroGain = total - origTotal;
  const showHeroGain = cvOn && origTotal > 0 && Math.abs(heroGain) > 0.005;
  const heroGainPct = showHeroGain ? (heroGain / origTotal) * 100 : 0;
  const showTrendDiff = cvOn && lineData.some(d => Math.abs(d.Invested - d.Original) > 0.005);

  const chartTabs = [
    ...(pieByType.length > 0 ? [{ key: 'types' as const, label: 'By Type' }] : []),
    ...(pieByName.length > 0 ? [{ key: 'holdings' as const, label: 'Holdings' }] : []),
    ...(scope === 'all' && lineData.length > 0 ? [{ key: 'trend' as const, label: 'Trend' }] : []),
    ...(pieByType.length > 0 ? [{ key: 'bar' as const, label: 'Bar' }] : []),
  ];
  const activeChartTab = chartTabs.find(t => t.key === chartTab)?.key ?? chartTabs[0]?.key ?? null;
  const reversedMonths = useMemo(() => [...byMonth].reverse(), [byMonth]);
  const visibleMonths = showAllMonths ? reversedMonths : reversedMonths.slice(0, 6);

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-3 py-3 gap-2">
          <button onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-base font-semibold flex-1 text-center bg-gradient-to-r from-[#065F46] via-[#10B981] to-[#34D399] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Portfolio</h1>
          <button
            type="button"
            onClick={() => nav('/savings')}
            className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15 active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-full bg-muted/70 p-0.5">
            {(['all', 'this'] as const).map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  scope === s
                    ? 'bg-card text-foreground shadow-sm font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {s === 'all' ? 'All Time' : 'This Month'}
              </button>
            ))}
          </div>
          <CurrentValueDropdown types={cvTypes} />
        </div>

        {/* Hero total */}
        <Card className="shadow-md rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15 dark:from-[#065F46]/30 dark:to-[#10B981]/20">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow shrink-0"><Briefcase className="w-6 h-6 text-white" /></div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{heroLabel}</p>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <p className="text-3xl font-extrabold tabular-nums bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">{formatAmount(total)}</p>
                  {showHeroGain && (
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                        heroGain >= 0
                          ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {heroGain >= 0 ? '+' : ''}{formatAmount(heroGain)} ({heroGain >= 0 ? '+' : ''}{heroGainPct.toFixed(1)}%)
                    </span>
                  )}
                </div>
                {cvOn && <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">Original invested: {formatAmount(origTotal)}</p>}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Report download */}
        <button
          onClick={downloadReport}
          disabled={reportBusy}
          className="w-full flex items-center justify-center gap-2 h-11 rounded-2xl border-0 shadow-md text-sm font-semibold text-white bg-gradient-to-r from-[#065F46] via-[#047857] to-[#10B981] active:scale-[0.98] transition disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          {reportBusy ? 'Building report…' : 'Download Portfolio Report (PDF)'}
        </button>

        {/* Type cards */}
        <div className="grid grid-cols-2 gap-3">
          {categoryCards.map(([t, { current: v, orig }], i) => {
            const hidden = isHidden(t);
            const gain = v - orig;
            const showGainBadge = !hidden && isAnyOn([t]) && orig > 0 && Math.abs(gain) > 0.005;
            const gainPct = showGainBadge ? (gain / orig) * 100 : 0;
            const positive = gain >= 0;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedCategory(t)}
                className={`text-left transition active:scale-[0.98] ${hidden ? 'opacity-55' : ''}`}
              >
                <Card className={`shadow-sm rounded-2xl h-full ${hidden ? 'border-dashed bg-muted/40' : ''}`}>
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between gap-1.5 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                        <p className="text-[11px] text-muted-foreground truncate">{t}</p>
                      </div>
                      {hidden && <EyeOff className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                    </div>
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <p className={`text-base font-bold tabular-nums ${hidden ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{formatAmount(v)}</p>
                      {showGainBadge && (
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
                            positive
                              ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399]'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {positive ? '+' : ''}{gainPct.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground tabular-nums mt-0.5">
                      {hidden ? 'Hidden' : `${total > 0 ? ((v / total) * 100).toFixed(1) : 0}% of total`}
                    </p>
                  </CardContent>
                </Card>
              </button>
            );
          })}
          {categoryCards.length === 0 && (
            <p className="col-span-2 text-xs text-muted-foreground text-center py-4">No investments {scope === 'this' ? 'this month' : 'yet'}.</p>
          )}
        </div>

        {/* Tabbed Charts */}
        {activeChartTab && (
          <Card className="shadow-sm rounded-2xl">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-semibold">
                  {activeChartTab === 'types'
                    ? 'By Type'
                    : activeChartTab === 'holdings'
                    ? 'Top Holdings'
                    : activeChartTab === 'trend'
                    ? 'Monthly Invested Trend'
                    : 'Invested by Type'}
                </p>
                {chartTabs.length > 1 && (
                  <div className="inline-flex items-center rounded-full bg-muted/70 p-0.5 overflow-x-auto max-w-full">
                    {chartTabs.map(t => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setChartTab(t.key)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition ${
                          activeChartTab === t.key
                            ? 'bg-card text-foreground shadow-sm font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeChartTab === 'types' && (
                <DonutChartBody
                  data={pieByType}
                  colors={COLORS}
                  centerLabel="Total"
                  centerValue={formatAmount(total)}
                  formatAmount={formatAmount}
                />
              )}

              {activeChartTab === 'holdings' && (
                <DonutChartBody
                  data={pieByName}
                  colors={[...COLORS.slice(2), ...COLORS.slice(0, 2)]}
                  centerLabel="Top 8"
                  centerValue={formatAmount(pieByName.reduce((s, d) => s + d.value, 0))}
                  formatAmount={formatAmount}
                />
              )}

              {activeChartTab === 'trend' && (
                <div className="space-y-2">
                  {showTrendDiff && (
                    <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Current Value
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 border-t-2 border-dashed border-slate-500" /> Original Principal
                      </span>
                    </div>
                  )}
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={lineData}>
                      <defs>
                        <linearGradient id="portfolioTrendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: number) => formatAmount(v)} />
                      {showTrendDiff && (
                        <Area
                          type="monotone"
                          dataKey="Original"
                          stroke="#64748B"
                          strokeWidth={1.75}
                          strokeDasharray="4 4"
                          fill="none"
                          dot={false}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="Invested"
                        stroke="#10B981"
                        strokeWidth={2.5}
                        fill="url(#portfolioTrendGrad)"
                        dot={{ r: 3, fill: '#065F46' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}

              {activeChartTab === 'bar' && (
                <ResponsiveContainer width="100%" height={210}>
                  <BarChart data={pieByType}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: number) => formatAmount(v)} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {pieByType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        )}

        {/* Past months table */}
        {scope === 'all' && reversedMonths.length > 0 && (
          <Card className="shadow-sm rounded-2xl overflow-hidden">
            <CardContent className="p-0">
              <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
                <p className="text-sm font-semibold">Past Months</p>
                {reversedMonths.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllMonths(v => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    {showAllMonths ? (
                      <>Show latest 6 <ChevronUp className="w-3.5 h-3.5" /></>
                    ) : (
                      <>Show all {reversedMonths.length} <ChevronDown className="w-3.5 h-3.5" /></>
                    )}
                  </button>
                )}
              </div>
              <div className="divide-y divide-border/40">
                {visibleMonths.map(m => (
                  <div key={m.k} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <span className="text-sm text-foreground">{MONTHS[m.month - 1]} {m.year}</span>
                      {cvOn && <p className="text-[10px] text-muted-foreground tabular-nums">Original: {formatAmount(m.orig)}</p>}
                    </div>
                    <span className="text-sm font-semibold text-foreground tabular-nums">{formatAmount(m.total)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between px-4 py-3 bg-[#10B981]/10 font-bold">
                  <span className="text-sm">Grand Total</span>
                  <div className="text-right tabular-nums">
                    <span className="text-sm text-[#065F46] dark:text-[#34D399]">{formatAmount(visibleAllEntries.reduce((s, r) => s + val(r), 0))}</span>
                    {cvOn && <p className="text-[10px] font-normal text-muted-foreground">Original: {formatAmount(visibleAllEntries.reduce((s, r) => s + raw(r), 0))}</p>}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={selectedCategory !== null} onOpenChange={(open) => { if (!open) setSelectedCategory(null); }}>
        <DialogContent className="max-w-sm w-[94vw] rounded-3xl">
          <DialogHeader>
            <DialogTitle>{selectedCategory}</DialogTitle>
          </DialogHeader>
          {selectedCategory && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-muted/40 p-3.5 text-center">
                <p className="text-2xl font-bold text-foreground">{formatAmount(selectedTotal)}</p>
                {cvOn && selectedOrigTotal !== selectedTotal && (
                  <p className="text-xs text-muted-foreground mt-0.5">Original: {formatAmount(selectedOrigTotal)}</p>
                )}
              </div>

              <div className="rounded-2xl border border-border/50 divide-y divide-border/50">
                <label className="flex items-center justify-between px-3.5 py-3 cursor-pointer">
                  <span className="text-sm font-medium text-foreground">Hide category</span>
                  <Switch
                    checked={isHidden(selectedCategory)}
                    onCheckedChange={(v) => setHidden(selectedCategory, v)}
                  />
                </label>
                <label className="flex items-center justify-between px-3.5 py-3 cursor-pointer">
                  <span className={`text-sm font-medium ${isHidden(selectedCategory) ? 'text-muted-foreground' : 'text-foreground'}`}>
                    Show in monthly trend chart
                  </span>
                  <Switch
                    checked={isInTrend(selectedCategory)}
                    disabled={isHidden(selectedCategory)}
                    onCheckedChange={(v) => setInTrend(selectedCategory, v)}
                  />
                </label>
              </div>

              {selectedHoldings.length > 0 && (
                <div className="rounded-2xl border border-border/50 divide-y divide-border/40 max-h-56 overflow-y-auto">
                  {selectedHoldings.map(h => (
                    <div key={h.name} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                      <span className="font-medium text-foreground truncate pr-2">{h.name}</span>
                      <span className="font-semibold text-foreground shrink-0">{formatAmount(h.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

