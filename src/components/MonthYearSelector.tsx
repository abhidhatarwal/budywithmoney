import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMonthYear } from '@/contexts/MonthYearContext';
import { usePageAccess } from '@/contexts/PageAccessContext';
import { Calendar, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface MonthYearSelectorProps {
  month: number;
  year: number;
  onMonthChange: (m: number) => void;
  onYearChange: (y: number) => void;
  /** Optional hide-amount toggle, rendered next to cycle toggle. */
  hideAmounts?: boolean;
  onHideToggle?: (v: boolean) => void;
}

const currentYear = new Date().getFullYear();
const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i);

const MonthYearSelector = ({ month, year, onMonthChange, onYearChange, hideAmounts, onHideToggle }: MonthYearSelectorProps) => {
  const { useCycle, setUseCycle, salaryDate, cycleLabel } = useMonthYear();
  const { isEnabled } = usePageAccess();
  const budgetEnabled = isEnabled('budget');
  const showHide = typeof hideAmounts === 'boolean' && !!onHideToggle;
  return (
    <div className="flex flex-col gap-1.5 items-end">
      <div className="flex gap-2">
        <Select value={String(month)} onValueChange={v => onMonthChange(Number(v))}>
          <SelectTrigger className="h-8 text-xs w-[120px] rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{MONTHS.map((m, i) => (<SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>))}</SelectContent>
        </Select>
        <Select value={String(year)} onValueChange={v => onYearChange(Number(v))}>
          <SelectTrigger className="h-8 text-xs w-[80px] rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{years.map(y => (<SelectItem key={y} value={String(y)}>{y}</SelectItem>))}</SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap justify-end">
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
