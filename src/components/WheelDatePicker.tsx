import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { useMonthYear } from '@/contexts/MonthYearContext';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  value?: string; // yyyy-MM-dd
  onChange: (v: string) => void;
  fromYear?: number;
  toYear?: number;
  title?: string;
  /** When true (default), defaults to dashboard month/year. Set false for free range like DOB. */
  dayOnly?: boolean;
}

const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Compact in-screen calendar picker. Renders a small centered dialog so it always fits the phone screen.
 * Backwards compatible with previous WheelDatePicker imports.
 */
export default function WheelDatePicker({ open, onOpenChange, value, onChange, fromYear, toYear, title = 'Pick a date', dayOnly = true }: Props) {
  let ctxMonth: number | null = null;
  let ctxYear: number | null = null;
  try {
    const my = useMonthYear();
    ctxMonth = my.month;
    ctxYear = my.year;
  } catch { /* outside provider */ }

  const now = new Date();
  const minY = fromYear ?? 2000;
  const maxY = toYear ?? now.getFullYear() + 5;

  const initial = value ? new Date(value) : (dayOnly && ctxYear != null && ctxMonth != null ? new Date(ctxYear, ctxMonth - 1, Math.min(now.getDate(), new Date(ctxYear, ctxMonth, 0).getDate())) : now);
  const [selected, setSelected] = useState<Date>(initial);
  const [viewMonth, setViewMonth] = useState<Date>(initial);

  useEffect(() => {
    if (!open) return;
    const d = value ? new Date(value) : (dayOnly && ctxYear != null && ctxMonth != null ? new Date(ctxYear, ctxMonth - 1, now.getDate() > new Date(ctxYear, ctxMonth, 0).getDate() ? 1 : now.getDate()) : now);
    setSelected(d);
    setViewMonth(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value, dayOnly, ctxMonth, ctxYear]);

  const confirm = (d?: Date) => {
    const final = d || selected;
    onChange(fmt(final));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] w-[92vw] p-4 rounded-2xl gap-3">
        <DialogHeader>
          <DialogTitle className="text-center text-sm font-semibold">{title}</DialogTitle>
        </DialogHeader>
        <div className="flex justify-center">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(d) => { if (d) { setSelected(d); } }}
            month={viewMonth}
            onMonthChange={setViewMonth}
            captionLayout={dayOnly ? 'buttons' : 'dropdown-buttons'}
            fromYear={minY}
            toYear={maxY}
            initialFocus
            className="p-0 [&_table]:w-full"
          />
        </div>
        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="flex-1 rounded-xl h-10" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button className="flex-1 rounded-xl h-10" onClick={() => confirm()}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
