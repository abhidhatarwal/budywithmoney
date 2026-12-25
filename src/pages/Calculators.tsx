import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAllSavings } from '@/hooks/useSavings';
import { useInvestmentPrefs } from '@/contexts/InvestmentPrefsContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { ArrowLeft, Calculator, Plus, Trash2 } from 'lucide-react';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function NumField({ label, value, onChange, suffix, placeholder }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; placeholder?: string }) {
  return (
    <div className="space-y-1 min-w-0">
      <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">{label}</label>
      <div className="relative">
        <Input type="number" inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} className="h-9 text-sm pr-10" placeholder={placeholder} />
        {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  );
}

function CalcCard({ title, icon, accent, children, result, ready }: { title: string; icon: string; accent: string; children: React.ReactNode; result: { label: string; value: string }[]; ready: boolean }) {
  return (
    <Card className="border-0 shadow-sm rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <p className="text-sm font-bold flex items-center gap-2"><span>{icon}</span>{title}</p>
        <div className="grid grid-cols-2 gap-2">{children}</div>
        <div className={`rounded-xl p-3 bg-gradient-to-br ${accent} space-y-1`}>
          {ready && result.map(r => (
            <div key={r.label} className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">{r.label}</span>
              <span className="text-sm font-bold text-foreground">{r.value}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SipCalc() {
  const { formatAmount } = useCurrency();
  const fmtVal = (n: number) => (isFinite(n) ? formatAmount(Math.round(n)) : '—');
  const [amt, setAmt] = useState('');
  const [rate, setRate] = useState('');
  const [years, setYears] = useState('');
  const P = Number(amt) || 0;
  const r = (Number(rate) || 0) / 100 / 12;
  const n = (Number(years) || 0) * 12;
  const ready = P > 0 && Number(rate) > 0 && n > 0;
  const fv = r === 0 ? P * n : P * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
  const invested = P * n;
  return (
    <CalcCard title="SIP Calculator" icon="📈" accent="from-[#065F46]/12 to-[#34D399]/15" ready={ready} result={[
      { label: 'Future Value', value: fmtVal(fv) },
      { label: 'Total Invested', value: fmtVal(invested) },
      { label: 'Wealth Gained', value: fmtVal(fv - invested) },
    ]}>
      <NumField label="Monthly SIP" value={amt} onChange={setAmt} placeholder="e.g. 5000" />
      <NumField label="Return %/yr" value={rate} onChange={setRate} suffix="%" placeholder="12" />
      <NumField label="Years" value={years} onChange={setYears} suffix="yr" placeholder="10" />
    </CalcCard>
  );
}

function SwpCalc() {
  const { formatAmount } = useCurrency();
  const fmtVal = (n: number) => (isFinite(n) ? formatAmount(Math.round(n)) : '—');
  const [corpus, setCorpus] = useState('');
  const [withdraw, setWithdraw] = useState('');
  const [rate, setRate] = useState('');
  const [years, setYears] = useState('');
  const C = Number(corpus) || 0;
  const W = Number(withdraw) || 0;
  const r = (Number(rate) || 0) / 100 / 12;
  const n = (Number(years) || 0) * 12;
  const ready = C > 0 && W > 0 && Number(rate) >= 0 && n > 0;
  let monthsLasted = 0;
  if (ready) {
    let bal = C;
    for (let i = 0; i < 12 * 100; i++) {
      bal = bal * (1 + r) - W;
      if (bal <= 0) break;
      monthsLasted = i + 1;
    }
  }
  let finalBal = C;
  for (let i = 0; i < n; i++) {
    finalBal = finalBal * (1 + r) - W;
    if (finalBal < 0) { finalBal = 0; break; }
  }
  return (
    <CalcCard title="SWP Calculator" icon="💸" accent="from-[#10B981]/12 to-[#34D399]/15" ready={ready} result={[
      { label: `Balance after ${years || '?'}y`, value: fmtVal(finalBal) },
      { label: 'Total Withdrawn', value: fmtVal(W * n) },
      { label: 'Corpus Lasts', value: monthsLasted >= 12 * 100 ? '100+ yrs' : `${Math.floor(monthsLasted / 12)}y ${monthsLasted % 12}m` },
    ]}>
      <NumField label="Corpus" value={corpus} onChange={setCorpus} placeholder="1000000" />
      <NumField label="Monthly W/D" value={withdraw} onChange={setWithdraw} placeholder="10000" />
      <NumField label="Return %/yr" value={rate} onChange={setRate} suffix="%" placeholder="8" />
      <NumField label="Years" value={years} onChange={setYears} suffix="yr" placeholder="10" />
    </CalcCard>
  );
}

function LumpsumCalc() {
  const { formatAmount } = useCurrency();
  const fmtVal = (n: number) => (isFinite(n) ? formatAmount(Math.round(n)) : '—');
  const [amt, setAmt] = useState('');
  const [rate, setRate] = useState('');
  const [years, setYears] = useState('');
  const P = Number(amt) || 0;
  const r = (Number(rate) || 0) / 100;
  const n = Number(years) || 0;
  const ready = P > 0 && Number(rate) > 0 && n > 0;
  const fv = P * Math.pow(1 + r, n);
  return (
    <CalcCard title="Lump Sum Calculator" icon="💰" accent="from-[#065F46]/12 to-[#10B981]/15" ready={ready} result={[
      { label: 'Future Value', value: fmtVal(fv) },
      { label: 'Invested', value: fmtVal(P) },
      { label: 'Wealth Gained', value: fmtVal(fv - P) },
    ]}>
      <NumField label="Amount" value={amt} onChange={setAmt} placeholder="100000" />
      <NumField label="Return %/yr" value={rate} onChange={setRate} suffix="%" placeholder="12" />
      <NumField label="Years" value={years} onChange={setYears} suffix="yr" placeholder="10" />
    </CalcCard>
  );
}

function FutureCapitalCalc() {
  const { formatAmount } = useCurrency();
  const fmtVal = (n: number) => (isFinite(n) ? formatAmount(Math.round(n)) : '—');
  const { data: allSavings } = useAllSavings();
  const { filterVisible } = useInvestmentPrefs();
  const currentCorpus = useMemo(
    () => filterVisible(allSavings).filter(s => s.type !== 'Emergency Fund').reduce((s, r) => s + Number(r.amount_invested), 0),
    [allSavings, filterVisible],
  );
  const [corpus, setCorpus] = useState('');
  const [monthly, setMonthly] = useState('');
  const [rate, setRate] = useState('');
  const [targetMonth, setTargetMonth] = useState('');
  const [targetYear, setTargetYear] = useState('');

  const C = Number(corpus) || 0;
  const M = Number(monthly) || 0;
  const r = (Number(rate) || 0) / 100 / 12;
  const now = new Date();
  const monthsAhead = (targetMonth && targetYear)
    ? Math.max(0, (Number(targetYear) - now.getFullYear()) * 12 + (Number(targetMonth) - 1 - now.getMonth()))
    : 0;
  const ready = (C > 0 || M > 0) && Number(rate) > 0 && monthsAhead > 0;
  const fvCorpus = C * Math.pow(1 + r, monthsAhead);
  const fvSip = r === 0 ? M * monthsAhead : M * ((Math.pow(1 + r, monthsAhead) - 1) / r) * (1 + r);
  const total = fvCorpus + fvSip;
  const invested = C + M * monthsAhead;

  return (
    <Card className="border-0 shadow-sm rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <p className="text-sm font-bold flex items-center gap-2"><span>🔮</span>Future Capital Calculator</p>
        <div className="grid grid-cols-2 gap-2">
          <NumField label="Current Corpus" value={corpus} onChange={setCorpus} placeholder={String(Math.round(currentCorpus) || '0')} />
          <NumField label="Monthly Invest" value={monthly} onChange={setMonthly} placeholder="e.g. 10000" />
          <NumField label="Expected %/yr" value={rate} onChange={setRate} suffix="%" placeholder="12" />
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Target Month</label>
            <Select value={targetMonth} onValueChange={setTargetMonth}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Month" /></SelectTrigger>
              <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <NumField label="Target Year" value={targetYear} onChange={setTargetYear} placeholder={String(now.getFullYear() + 10)} />
        </div>
        <div className="rounded-xl p-3 bg-gradient-to-br from-[#065F46]/12 to-[#34D399]/15 space-y-1">
          {ready && <>
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Projected Wealth</span><span className="text-base font-extrabold text-[#065F46] dark:text-[#34D399]">{fmtVal(total)}</span></div>
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Total Invested</span><span className="text-sm font-bold">{fmtVal(invested)}</span></div>
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Wealth Gained</span><span className="text-sm font-bold text-emerald-600">{fmtVal(total - invested)}</span></div>
          </>}
        </div>
      </CardContent>
    </Card>
  );
}

// ---- India Tax Calculator (FY 2025-26) ----
type Slab = { upto: number; rate: number };
const NEW_SLABS: Slab[] = [
  { upto: 400000, rate: 0 },
  { upto: 800000, rate: 0.05 },
  { upto: 1200000, rate: 0.10 },
  { upto: 1600000, rate: 0.15 },
  { upto: 2000000, rate: 0.20 },
  { upto: 2400000, rate: 0.25 },
  { upto: Infinity, rate: 0.30 },
];
function oldSlabs(age: 'lt60'|'60-79'|'80+'): Slab[] {
  const base = age === '80+' ? 500000 : age === '60-79' ? 300000 : 250000;
  return [
    { upto: base, rate: 0 },
    { upto: 500000, rate: 0.05 },
    { upto: 1000000, rate: 0.20 },
    { upto: Infinity, rate: 0.30 },
  ];
}
function computeSlab(taxable: number, slabs: Slab[]) {
  const rows: { from: number; to: number; rate: number; tax: number }[] = [];
  let prev = 0;
  let rem = Math.max(0, taxable);
  let total = 0;
  for (const s of slabs) {
    const width = s.upto - prev;
    const part = Math.min(rem, width);
    const tax = part * s.rate;
    rows.push({ from: prev, to: s.upto, rate: s.rate, tax });
    total += tax;
    rem -= part;
    prev = s.upto;
    if (rem <= 0) break;
  }
  return { rows, total };
}
function surcharge(tax: number, taxable: number, regime: 'new'|'old') {
  let rate = 0;
  if (taxable > 50000000) rate = regime === 'new' ? 0.25 : 0.37;
  else if (taxable > 20000000) rate = 0.25;
  else if (taxable > 10000000) rate = 0.15;
  else if (taxable > 5000000) rate = 0.10;
  return tax * rate;
}

type IncomeRow = { id: string; label: string; amount: string };

function TaxCalc() {
  const fmtINR = (n: number) => (isFinite(n) ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n)) : '—');
  const [regime, setRegime] = useState<'new' | 'old'>('new');
  const [salaried, setSalaried] = useState<'yes' | 'no'>('yes');
  const [age, setAge] = useState<'lt60'|'60-79'|'80+'>('lt60');
  const [incomes, setIncomes] = useState<IncomeRow[]>([{ id: crypto.randomUUID(), label: 'Salary', amount: '' }]);
  const [ded80c, setDed80c] = useState('');
  const [ded80d, setDed80d] = useState('');
  const [hra, setHra] = useState('');
  const [homeLoan, setHomeLoan] = useState('');
  const [nps, setNps] = useState('');
  const [otherDed, setOtherDed] = useState('');

  const addIncome = () => setIncomes(p => [...p, { id: crypto.randomUUID(), label: '', amount: '' }]);
  const updIncome = (id: string, patch: Partial<IncomeRow>) => setIncomes(p => p.map(r => r.id === id ? { ...r, ...patch } : r));
  const delIncome = (id: string) => setIncomes(p => p.filter(r => r.id !== id));

  const G = incomes.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const ready = G > 0;

  let std = 0;
  let chapterVI = 0;
  if (regime === 'new') {
    std = salaried === 'yes' ? 75000 : 0;
  } else {
    std = salaried === 'yes' ? 50000 : 0;
    chapterVI = Math.min(150000, Number(ded80c) || 0)
      + (Number(ded80d) || 0)
      + (Number(hra) || 0)
      + (Number(homeLoan) || 0)
      + Math.min(50000, Number(nps) || 0)
      + (Number(otherDed) || 0);
  }
  const taxable = Math.max(0, G - std - chapterVI);
  const slabs = regime === 'new' ? NEW_SLABS : oldSlabs(age);
  const { rows, total: slabTax } = computeSlab(taxable, slabs);
  // Rebate u/s 87A
  let rebate = 0;
  if (regime === 'new' && taxable <= 1200000) rebate = slabTax;
  if (regime === 'old' && taxable <= 500000) rebate = Math.min(12500, slabTax);
  const afterRebate = Math.max(0, slabTax - rebate);
  const sur = surcharge(afterRebate, taxable, regime);
  const cess = (afterRebate + sur) * 0.04;
  const totalTax = afterRebate + sur + cess;
  const inHand = G - totalTax;

  return (
    <Card className="border-0 shadow-sm rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <p className="text-sm font-bold flex items-center gap-2"><span>🇮🇳</span>Income Tax Calculator (FY 2025-26)</p>

        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Regime</label>
            <Select value={regime} onValueChange={(v: 'new' | 'old') => setRegime(v)}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="old">Old</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Salaried</label>
            <Select value={salaried} onValueChange={(v: 'yes' | 'no') => setSalaried(v)}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Yes</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Age</label>
            <Select value={age} onValueChange={(v: 'lt60' | '60-79' | '80+') => setAge(v)}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="lt60">&lt; 60</SelectItem>
                <SelectItem value="60-79">60–79</SelectItem>
                <SelectItem value="80+">80+</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Income ledger */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Income Sources</label>
            <Button type="button" size="sm" variant="outline" onClick={addIncome} className="h-7 rounded-lg text-[11px] gap-1"><Plus className="w-3 h-3" /> Add</Button>
          </div>
          {incomes.map(r => (
            <div key={r.id} className="flex items-center gap-1.5">
              <Input value={r.label} onChange={e => updIncome(r.id, { label: e.target.value })} className="h-9 text-xs flex-1" placeholder="Label" />
              <Input type="number" inputMode="decimal" value={r.amount} onChange={e => updIncome(r.id, { amount: e.target.value })} className="h-9 text-xs w-28" placeholder="Amount" />
              {incomes.length > 1 && <button type="button" onClick={() => delIncome(r.id)} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted/60"><Trash2 className="w-3.5 h-3.5" /></button>}
            </div>
          ))}
          <div className="flex items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5">
            <span className="text-[11px] font-semibold">Gross Total</span>
            <span className="text-sm font-bold">{fmtINR(G)}</span>
          </div>
        </div>

        {regime === 'old' && (
          <div className="grid grid-cols-2 gap-2">
            <NumField label="80C" value={ded80c} onChange={setDed80c} placeholder="150000" />
            <NumField label="80D" value={ded80d} onChange={setDed80d} placeholder="25000" />
            <NumField label="HRA exempt" value={hra} onChange={setHra} placeholder="0" />
            <NumField label="Home Loan Int." value={homeLoan} onChange={setHomeLoan} placeholder="200000" />
            <NumField label="NPS 80CCD(1B)" value={nps} onChange={setNps} placeholder="50000" />
            <NumField label="Other" value={otherDed} onChange={setOtherDed} placeholder="0" />
          </div>
        )}

        {ready && (
          <div className="rounded-xl p-3 bg-gradient-to-br from-[#065F46]/10 to-[#34D399]/15 space-y-1">
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Gross Income</span><span className="text-sm font-semibold">{fmtINR(G)}</span></div>
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Standard Deduction</span><span className="text-sm font-semibold">−{fmtINR(std)}</span></div>
            {regime === 'old' && <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Chapter VI-A</span><span className="text-sm font-semibold">−{fmtINR(chapterVI)}</span></div>}
            <div className="flex items-center justify-between pt-1 border-t border-border/40"><span className="text-[11px] font-semibold">Taxable Income</span><span className="text-sm font-bold">{fmtINR(taxable)}</span></div>

            <div className="pt-2 space-y-0.5">
              <p className="text-[10px] uppercase font-bold text-muted-foreground">Slab Breakdown</p>
              {rows.filter(r => r.tax > 0 || (r.from < taxable && r.rate === 0)).map((r, i) => (
                <div key={i} className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">{fmtINR(r.from)}–{r.to === Infinity ? '∞' : fmtINR(r.to)}</span>
                  <span>{fmtINR(r.tax)}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-border/40"><span className="text-[11px] text-muted-foreground">Tax on Slabs</span><span className="text-sm font-semibold">{fmtINR(slabTax)}</span></div>
            {rebate > 0 && <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Rebate 87A</span><span className="text-sm font-semibold text-emerald-600">−{fmtINR(rebate)}</span></div>}
            {sur > 0 && <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Surcharge</span><span className="text-sm font-semibold">{fmtINR(sur)}</span></div>}
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Cess 4%</span><span className="text-sm font-semibold">{fmtINR(cess)}</span></div>
            <div className="flex items-center justify-between pt-1 border-t border-border/40"><span className="text-[11px] font-semibold">Total Tax</span><span className="text-base font-extrabold text-[#065F46] dark:text-[#34D399]">{fmtINR(totalTax)}</span></div>
            <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">In-Hand</span><span className="text-sm font-bold text-emerald-600">{fmtINR(inHand)}</span></div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}


function LoanEmiCalc() {
  const { formatAmount } = useCurrency();
  const fmtVal = (n: number) => (isFinite(n) ? formatAmount(Math.round(n)) : '—');
  const [principal, setPrincipal] = useState('');
  const [rate, setRate] = useState('');
  const [years, setYears] = useState('');
  const P = Number(principal) || 0;
  const r = (Number(rate) || 0) / 100 / 12;
  const n = (Number(years) || 0) * 12;
  const ready = P > 0 && Number(rate) > 0 && n > 0;
  const emi = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const totalPay = emi * n;
  const totalInterest = totalPay - P;

  return (
    <CalcCard title="Loan / EMI Calculator" icon="🏦" accent="from-[#065F46]/12 to-[#34D399]/15" ready={ready} result={[
      { label: 'Monthly EMI', value: fmtVal(emi) },
      { label: 'Total Interest', value: fmtVal(totalInterest) },
      { label: 'Total Payment', value: fmtVal(totalPay) },
    ]}>
      <NumField label="Loan Amount" value={principal} onChange={setPrincipal} placeholder="500000" />
      <NumField label="Interest %/yr" value={rate} onChange={setRate} suffix="%" placeholder="9" />
      <NumField label="Tenure" value={years} onChange={setYears} suffix="yr" placeholder="5" />
    </CalcCard>
  );
}

export default function CalculatorsPage() {
  const nav = useNavigate();
  return (
    <div className="-mx-4 -mt-4">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-3 py-3 gap-2">
          <button onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-base font-semibold flex-1 text-center bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">Calculators</h1>
          <div className="w-9" />
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pt-3 space-y-3">
        <Card className="border-0 shadow-md rounded-3xl bg-gradient-to-br from-[#065F46]/15 via-[#10B981]/12 to-[#34D399]/15">
          <CardContent className="p-5 flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#065F46] to-[#10B981] flex items-center justify-center shadow"><Calculator className="w-6 h-6 text-white" /></div>
            <div>
              <p className="text-sm font-bold">Financial Calculators</p>
            </div>
          </CardContent>
        </Card>

        <SipCalc />
        <SwpCalc />
        <LumpsumCalc />
        <FutureCapitalCalc />
        <TaxCalc />
        <LoanEmiCalc />
      </div>
    </div>
  );
}
