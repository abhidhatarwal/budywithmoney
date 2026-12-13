import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function AmountDialog({
  open,
  onOpenChange,
  title,
  symbol = '',
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  symbol?: string;
  onSubmit: (amount: number) => void;
}) {
  const [value, setValue] = useState('');
  useEffect(() => { if (open) setValue(''); }, [open]);

  const submit = () => {
    const n = Number(value);
    if (!isFinite(n) || n <= 0) return;
    onSubmit(n);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xs rounded-2xl">
        <DialogHeader><DialogTitle className="text-base">{title}</DialogTitle></DialogHeader>
        <div className="flex items-center gap-2">
          {symbol && <span className="text-xl font-bold text-muted-foreground">{symbol}</span>}
          <Input
            autoFocus
            type="number"
            inputMode="decimal"
            step="0.001"
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
            placeholder="0.000"
            className="h-12 text-xl font-bold text-center"
          />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1 h-10 rounded-xl">Cancel</Button>
          <Button onClick={submit} className="flex-1 h-10 rounded-xl">Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
