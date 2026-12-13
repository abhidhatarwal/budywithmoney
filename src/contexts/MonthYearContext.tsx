import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { usePageAccess } from './PageAccessContext';
import { supabase } from '@/integrations/supabase/client';

interface MonthYearContextType {
  month: number;
  year: number;
  setMonth: (m: number) => void;
  setYear: (y: number) => void;
  label: string;
  // Cycle additions
  salaryDate: number | null;       // 1..31, null = use calendar months
  setSalaryDate: (d: number | null) => void;
  useCycle: boolean;               // true => bucket by salary cycle, false => calendar month
  setUseCycle: (v: boolean) => void;
  cycleStart: Date;                // first day of current cycle (or month if !useCycle)
  cycleEnd: Date;                  // exclusive
  cycleLabel: string;
  /** Compute the effective (cycle-mapped) month/year for a given date string (YYYY-MM-DD). */
  cycleOf: (date: string | Date) => { month: number; year: number };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const MonthYearContext = createContext<MonthYearContextType | null>(null);

/**
 * Given a date and a salary day-of-month, return the cycle bucket:
 *   cycle = the calendar month whose salary-day STARTED on or before the date.
 * E.g. salaryDate=7, date=2026-05-03 => cycle = April 2026 (cycle started Apr 7)
 *      salaryDate=7, date=2026-05-08 => cycle = May 2026
 */
function computeCycle(date: Date, salaryDate: number): { month: number; year: number; start: Date; end: Date } {
  const day = date.getDate();
  let m = date.getMonth() + 1; // 1..12
  let y = date.getFullYear();
  if (day < salaryDate) {
    // Belongs to previous month's cycle
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
  }
  // Effective salary day this month (clamp to month length)
  const start = new Date(y, m - 1, Math.min(salaryDate, daysInMonth(y, m)));
  const nextM = m === 12 ? 1 : m + 1;
  const nextY = m === 12 ? y + 1 : y;
  const end = new Date(nextY, nextM - 1, Math.min(salaryDate, daysInMonth(nextY, nextM)));
  return { month: m, year: y, start, end };
}

function daysInMonth(y: number, m: number) {
  return new Date(y, m, 0).getDate();
}

export function MonthYearProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { isEnabled } = usePageAccess();
  const budgetEnabled = isEnabled('budget');
  const today = new Date();
  const [salaryDate, setSalaryDateState] = useState<number | null>(null);
  const [useCycle, setUseCycleState] = useState<boolean>(true);

  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());

  // Load salary_date from profile
  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('salary_date').eq('user_id', user.id).maybeSingle().then(({ data }) => {
      const sd = (data as any)?.salary_date as number | null | undefined;
      if (sd && sd >= 1 && sd <= 31) {
        setSalaryDateState(sd);
        if (budgetEnabled) {
          const c = computeCycle(new Date(), sd);
          setMonth(c.month);
          setYear(c.year);
        }
      }
    });
    // load preference
    try {
      const v = localStorage.getItem('bwm_use_cycle');
      if (v !== null) setUseCycleState(v === '1');
    } catch { /* ignore */ }
  }, [user]);

  // Re-bucket active month/year whenever budget page visibility toggles
  useEffect(() => {
    const now = new Date();
    if (budgetEnabled && useCycle && salaryDate) {
      const c = computeCycle(now, salaryDate);
      setMonth(c.month);
      setYear(c.year);
    } else if (!budgetEnabled) {
      setMonth(now.getMonth() + 1);
      setYear(now.getFullYear());
    }
  }, [budgetEnabled, salaryDate, useCycle]);

  const setSalaryDate = (d: number | null) => {
    setSalaryDateState(d);
    if (d && budgetEnabled) {
      const c = computeCycle(new Date(), d);
      setMonth(c.month);
      setYear(c.year);
    }
  };
  const setUseCycle = (v: boolean) => {
    setUseCycleState(v);
    try { localStorage.setItem('bwm_use_cycle', v ? '1' : '0'); } catch { /* ignore */ }
  };

  const effectiveSalaryDate = budgetEnabled ? salaryDate : null;
  const effectiveUseCycle = budgetEnabled && useCycle;

  // Compute the active window
  const activeSalary = effectiveUseCycle && effectiveSalaryDate ? effectiveSalaryDate : 1;
  const cycleAnchor = new Date(year, month - 1, Math.min(activeSalary, daysInMonth(year, month)));
  const nextM = month === 12 ? 1 : month + 1;
  const nextY = month === 12 ? year + 1 : year;
  const cycleEnd = effectiveUseCycle && effectiveSalaryDate
    ? new Date(nextY, nextM - 1, Math.min(activeSalary, daysInMonth(nextY, nextM)))
    : new Date(nextY, nextM - 1, 1);
  const cycleStart = effectiveUseCycle && effectiveSalaryDate ? cycleAnchor : new Date(year, month - 1, 1);

  const label = `${MONTHS[month - 1]} ${year}`;
  const cycleLabel = effectiveUseCycle && effectiveSalaryDate
    ? `${FULL_MONTHS[month - 1]} cycle • ${cycleStart.getDate()} ${MONTHS[cycleStart.getMonth()]} – ${new Date(cycleEnd.getTime() - 86400000).getDate()} ${MONTHS[(cycleEnd.getMonth() + 12 - (cycleEnd.getDate() === 1 ? 1 : 0)) % 12]}`
    : label;

  const cycleOf = (date: string | Date) => {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (effectiveUseCycle && effectiveSalaryDate) {
      const c = computeCycle(d, effectiveSalaryDate);
      return { month: c.month, year: c.year };
    }
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  };

  return (
    <MonthYearContext.Provider value={{
      month,
      year,
      setMonth,
      setYear,
      label,
      salaryDate: effectiveSalaryDate,
      setSalaryDate,
      useCycle: effectiveUseCycle,
      setUseCycle,
      cycleStart,
      cycleEnd,
      cycleLabel,
      cycleOf,
    }}>
      {children}
    </MonthYearContext.Provider>
  );
}

export function useMonthYear() {
  const ctx = useContext(MonthYearContext);
  if (!ctx) throw new Error('useMonthYear must be used within MonthYearProvider');
  return ctx;
}
