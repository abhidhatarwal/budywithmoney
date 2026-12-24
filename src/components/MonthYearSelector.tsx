import { useState } from 'react';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Calendar, ChevronLeft, ChevronRight, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface MonthYearSelectorProps {
  month: number;
  year: number;
  onMonthChange: (m: number) => void;
  onYearChange: (y: number) => void;
  /** Optional hide-amount toggle, rendered next to cycle toggle. */
  hideAmounts?: boolean;
  onHideToggle?: (v: boolean) => void;
}

const MonthYearSelector = ({
  month,
  year,
  onMonthChange,
  onYearChange,
  hideAmounts,
  onHideToggle,
}: MonthYearSelectorProps) => {
  const { useCycle, setUseCycle, salaryDate, cycleLabel } = useMonthYear();
  const { isEnabled } = usePageAccess();
  const budgetEnabled = isEnabled('budget');
  const showHide = typeof hideAmounts === 'boolean' && !!onHideToggle;
  const [open, setOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(year);

  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  const isCurrentPeriod = month === curMonth && year === curYear;

  const stepMonth = (delta: -1 | 1) => {
    let nextM = month + delta;
    let nextY = year;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    if (nextY !== year) onYearChange(nextY);
    onMonthChange(nextM);
  };

  const selectMonthYear = (m: number, y: number) => {
    if (y !== year) onYearChange(y);
    if (m !== month) onMonthChange(m);
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-1.5 items-end">
      {/* Pill stepper: [ < ] [ Month Year ] [ > ] */}
      <div className="inline-flex items-center rounded-full bg-card border border-border/70 shadow-sm p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label="Previous month"
          className="w-7 h-7 rounded-full flex items-center justify-center text-foreground/80 hover:bg-[#10B981]/15 hover:text-[#065F46] dark:hover:text-[#34D399] active:scale-90 transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <Popover
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (v) setPickerYear(year);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Choose month and year"
              className="px-2.5 h-7 rounded-full text-xs font-bold tracking-tight text-foreground hover:bg-[#10B981]/10 active:scale-95 transition flex items-center gap-1.5 min-w-[92px] justify-center"
            >
              <Calendar className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{SHORT_MONTHS[month - 1]} {year}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-3 rounded-2xl border-border/60 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => setPickerYear(y => y - 1)}
                aria-label="Previous year"
                className="w-8 h-8 rounded-xl bg-muted/60 hover:bg-muted flex items-center justify-center active:scale-90 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-bold text-foreground">{pickerYear}</span>
              <button
                type="button"
                onClick={() => setPickerYear(y => y + 1)}
                aria-label="Next year"
                className="w-8 h-8 rounded-xl bg-muted/60 hover:bg-muted flex items-center justify-center active:scale-90 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {SHORT_MONTHS.map((mName, idx) => {
                const mNum = idx + 1;
                const selected = mNum === month && pickerYear === year;
                const todayCell = mNum === curMonth && pickerYear === curYear;
                return (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => selectMonthYear(mNum, pickerYear)}
                    className={cn(
                      'h-9 rounded-xl text-xs font-semibold transition active:scale-95',
                      selected
                        ? 'bg-gradient-to-br from-[#065F46] to-[#10B981] text-white shadow-sm'
                        : todayCell
                          ? 'bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399] border border-[#10B981]/35'
                          : 'hover:bg-muted/70 text-foreground/85',
                    )}
                  >
                    {mName}
                  </button>
                );
              })}
            </div>

            {!isCurrentPeriod && (
              <button
                type="button"
                onClick={() => selectMonthYear(curMonth, curYear)}
                className="mt-2.5 w-full h-8 rounded-xl bg-[#10B981]/12 hover:bg-[#10B981]/20 text-[#065F46] dark:text-[#34D399] text-xs font-semibold transition active:scale-95"
              >
                Jump to {SHORT_MONTHS[curMonth - 1]} {curYear}
              </button>
            )}
          </PopoverContent>
        </Popover>

        <button
          type="button"
          onClick={() => stepMonth(1)}
          aria-label="Next month"
          className="w-7 h-7 rounded-full flex items-center justify-center text-foreground/80 hover:bg-[#10B981]/15 hover:text-[#065F46] dark:hover:text-[#34D399] active:scale-90 transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Compact toggles row */}
      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        {!isCurrentPeriod && (
          <button
            type="button"
            onClick={() => selectMonthYear(curMonth, curYear)}
            className="px-2 py-1 rounded-full bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399] text-[10px] font-semibold hover:bg-[#10B981]/25 active:scale-95 transition"
          >
            Today
          </button>
        )}
        {budgetEnabled && salaryDate && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-primary/10 text-[10px]">
            {useCycle ? <RefreshCw className="w-3 h-3 text-primary" /> : <Calendar className="w-3 h-3 text-primary" />}
            <span className="text-foreground/80 font-medium">{useCycle ? 'Cycle' : 'Month'}</span>
            <Switch checked={useCycle} onCheckedChange={setUseCycle} className="scale-75 -my-1" />
          </div>
        )}
        {showHide && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-muted/70 text-[10px]">
            {hideAmounts ? <EyeOff className="w-3 h-3 text-foreground/70" /> : <Eye className="w-3 h-3 text-foreground/70" />}
            <span className="text-foreground/80 font-medium">Hide</span>
            <Switch checked={hideAmounts} onCheckedChange={onHideToggle} className="scale-75 -my-1" />
          </div>
        )}
      </div>

      {budgetEnabled && useCycle && salaryDate && (
        <span className="text-[10px] text-muted-foreground">{cycleLabel}</span>
      )}
    </div>
  );
};

export default MonthYearSelector;
