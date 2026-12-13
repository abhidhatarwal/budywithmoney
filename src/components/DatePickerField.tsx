import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import WheelDatePicker from '@/components/WheelDatePicker';

interface Props {
  value: string; // yyyy-MM-dd
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  fromYear?: number;
  toYear?: number;
}

export default function DatePickerField({ value, onChange, placeholder = 'Pick date', className, fromYear, toYear }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn(
          'w-full min-w-0 justify-start text-left font-normal h-9 px-2.5 text-xs rounded-lg',
          !value && 'text-muted-foreground',
          className,
        )}
      >
        <CalendarIcon className="mr-1.5 h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{value ? format(new Date(value), 'd MMM yy') : placeholder}</span>
      </Button>
      <WheelDatePicker
        open={open}
        onOpenChange={setOpen}
        value={value}
        onChange={onChange}
        fromYear={fromYear}
        toYear={toYear}
      />
    </>
  );
}
