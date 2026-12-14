import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAllSavings, collectSavingsTypes } from '@/hooks/useSavings';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { useCurrentValue } from '@/contexts/CurrentValueContext';
import CurrentValueDropdown from '@/components/CurrentValueDropdown';
import { exportPortfolioReport } from '@/lib/portfolioReport';
import { ArrowLeft, Briefcase, PieChart as PieIcon, BarChart3, FileDown } from 'lucide-react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid,
} from 'recharts';


const COLORS = ['hsl(217, 91%, 60%)', 'hsl(152, 60%, 52%)', 'hsl(38, 92%, 50%)', 'hsl(280, 60%, 55%)', 'hsl(0, 72%, 51%)', 'hsl(180, 60%, 50%)', 'hsl(330, 60%, 55%)', 'hsl(45, 90%, 55%)'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Scope = 'this' | 'all';

export default function Portfolio() {
  const nav = useNavigate();
  const { month, year, label } = useMonthYear();
  const { formatAmount, symbol } = useCurrency();
  const { data: allSavings } = useAllSavings();
  const [scope, setScope] = useState<Scope>('all');
  const { project, isAnyOn } = useCurrentValue();
  const val = (s: { amount_invested: number | string; month: number; year: number; type: string }) =>
    project(Number(s.amount_invested), s.month, s.year, s.type);
  const raw = (s: { amount_invested: number | string }) => Number(s.amount_invested);
  const cvTypes = useMemo(() => [...collectSavingsTypes(allSavings), 'Emergency Fund'], [allSavings]);
  const cvOn = isAnyOn(cvTypes);
  const heroLabel = `${scope === 'all' ? 'All-Time Invested' : `Invested in ${label}`}${cvOn ? ' · Current Value' : ''}`;

  const nonEf = useMemo(() => (allSavings || []).filter(s => s.type !== 'Emergency Fund'), [allSavings]);
  const scoped = useMemo(() => scope === 'this' ? nonEf.filter(s => s.month === month && s.year === year) : nonEf, [nonEf, scope, month, year]);
  const origTotal = scoped.reduce((s, r) => s + raw(r), 0);

  const total = scoped.reduce((s, r) => s + val(r), 0);

  // Aggregations
  const byType: Record<string, number> = {};
  scoped.forEach(s => { byType[s.type] = (byType[s.type] || 0) + val(s); });
  const byName: Record<string, number> = {};
  scoped.forEach(s => { byName[s.name] = (byName[s.name] || 0) + val(s); });

  const pieByType = Object.entries(byType).filter(([, v]) => v !== 0).map(([name, value]) => ({ name, value }));
  const pieByName = Object.entries(byName).filter(([, v]) => v !== 0).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);

  // Monthly trend (all-time view)
  const byMonth = useMemo(() => {
    const m: Record<string, { k: string; year: number; month: number; total: number; orig: number }> = {};
    nonEf.forEach(s => {
      const k = `${s.year}-${String(s.month).padStart(2, '0')}`;
      if (!m[k]) m[k] = { k, year: s.year, month: s.month, total: 0, orig: 0 };
      m[k].total += val(s);
      m[k].orig += raw(s);
    });
    return Object.values(m).sort((a, b) => (a.year - b.year) || (a.month - b.month));
  }, [nonEf]);

  const lineData = byMonth.map(r => ({
    label: `${MONTHS[r.month - 1]} ${String(r.year).slice(-2)}`,
    Invested: Number(r.total.toFixed(2)),
    Original: Number(r.orig.toFixed(2)),
  }));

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

      const sortedEntries = [...scoped].sort(
        (a, b) => (b.year - a.year) || (b.month - a.month) || (val(b) - val(a)),
      );

      const allEf = (allSavings || []).filter(s => s.type === 'Emergency Fund');
      const scopedEf = (scope === 'this' ? allEf.filter(s => s.month === month && s.year === year) : allEf)
        .sort((a, b) => (b.year - a.year) || (b.month - a.month) || (val(b) - val(a)));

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
        entries: sortedEntries.map(s => ({
          name: s.name,
          type: s.type,
          period: `${MONTHS[s.month - 1]} ${s.year}`,
          original: raw(s),
          current: val(s),
          notes: s.notes,
        })),
        emergencyFund: scopedEf.length > 0
          ? {
              total: scopedEf.reduce((sum, s) => sum + val(s), 0),
              originalTotal: scopedEf.reduce((sum, s) => sum + raw(s), 0),
              entries: scopedEf.map(s => ({
                name: s.name,
                type: s.type,
                period: `${MONTHS[s.month - 1]} ${s.year}`,
                original: raw(s),
                current: val(s),
                notes: s.notes,
              })),
            }
          : undefined,
      });
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-md mx-auto flex items-center justify-between px-3 py-3 gap-2">
          <button onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-base font-semibold flex-1 text-center bg-gradient-to-r from-indigo-500 to-fuchsia-500 bg-clip-text text-transparent">Portfolio</h1>
          <Select value={scope} onValueChange={(v: Scope) => setScope(v)}>
            <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="this">This Month</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 py-4 space-y-4">
        <div className="flex justify-center"><CurrentValueDropdown types={cvTypes} /></div>

        {/* Hero total */}
        <Card className="border-0 shadow-md rounded-3xl bg-gradient-to-br from-indigo-500/15 via-violet-500/15 to-fuchsia-500/15">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 flex items-center justify-center shadow"><Briefcase className="w-6 h-6 text-white" /></div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{heroLabel}</p>
                <p className="text-3xl font-extrabold bg-gradient-to-r from-indigo-500 to-fuchsia-500 bg-clip-text text-transparent">{formatAmount(total)}</p>
                {cvOn && <p className="text-[11px] text-muted-foreground mt-0.5">Original invested: {formatAmount(origTotal)}</p>}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Report download */}
        <button
          onClick={downloadReport}
          disabled={reportBusy}
          className="w-full flex items-center justify-center gap-2 h-11 rounded-2xl border-0 shadow-md text-sm font-semibold text-white bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 active:scale-[0.98] transition disabled:opacity-60"
        >
          <FileDown className="w-4 h-4" />
          {reportBusy ? 'Building report…' : 'Download Portfolio Report (PDF)'}
        </button>

        {/* Type cards */}
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([t, v], i) => (
            <Card key={t} className="border-0 shadow-sm rounded-2xl">
              <CardContent className="p-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  <p className="text-[11px] text-muted-foreground">{t}</p>
                </div>
                <p className="text-base font-bold text-foreground">{formatAmount(v)}</p>
                <p className="text-[10px] text-muted-foreground">{total > 0 ? ((v / total) * 100).toFixed(1) : 0}% of total</p>
              </CardContent>
            </Card>
          ))}
          {Object.keys(byType).length === 0 && (
            <p className="col-span-2 text-xs text-muted-foreground text-center py-4">No investments {scope === 'this' ? 'this month' : 'yet'}.</p>
          )}
        </div>

        {/* Pie: by type */}
        {pieByType.length > 0 && (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2"><PieIcon className="w-4 h-4 text-indigo-500" /><p className="text-sm font-semibold">By Type</p></div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieByType} cx="50%" cy="50%" outerRadius={70} dataKey="value" labelLine={false}>
                    {pieByType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatAmount(v)} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Pie: by name */}
        {pieByName.length > 0 && (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2"><PieIcon className="w-4 h-4 text-fuchsia-500" /><p className="text-sm font-semibold">Top Holdings</p></div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieByName} cx="50%" cy="50%" outerRadius={70} dataKey="value" labelLine={false}>
                    {pieByName.map((_, i) => <Cell key={i} fill={COLORS[(i + 2) % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatAmount(v)} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Trend over months (all-time) */}
        {scope === 'all' && lineData.length > 0 && (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2"><BarChart3 className="w-4 h-4 text-emerald-500" /><p className="text-sm font-semibold">Monthly Invested Trend</p></div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={lineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: number) => formatAmount(v)} />
                  <Line type="monotone" dataKey="Invested" stroke="hsl(217, 91%, 60%)" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Past months table */}
        {scope === 'all' && byMonth.length > 0 && (
          <Card className="border-0 shadow-sm rounded-2xl overflow-hidden">
            <CardContent className="p-0">
              <div className="px-4 py-3 border-b border-border/40"><p className="text-sm font-semibold">Past Months</p></div>
              <div className="divide-y divide-border/40">
                {[...byMonth].reverse().map(m => (
                  <div key={m.k} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <span className="text-sm text-foreground">{MONTHS[m.month - 1]} {m.year}</span>
                      {cvOn && <p className="text-[10px] text-muted-foreground">Original: {formatAmount(m.orig)}</p>}
                    </div>
                    <span className="text-sm font-semibold text-foreground">{formatAmount(m.total)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between px-4 py-3 bg-violet-500/10 font-bold">
                  <span className="text-sm">Grand Total</span>
                  <div className="text-right">
                    <span className="text-sm text-violet-600">{formatAmount(nonEf.reduce((s, r) => s + val(r), 0))}</span>
                    {cvOn && <p className="text-[10px] font-normal text-muted-foreground">Original: {formatAmount(origTotal)}</p>}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Bar by type */}
        {pieByType.length > 0 && (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-4">
              <p className="text-sm font-semibold mb-2">Invested by Type</p>
              <ResponsiveContainer width="100%" height={200}>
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
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

