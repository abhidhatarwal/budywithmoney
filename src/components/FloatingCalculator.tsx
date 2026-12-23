import { useEffect, useRef, useState } from 'react';
import { Calculator as CalcIcon, X, Delete } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const btnBase =
  'relative h-[72px] sm:h-[76px] rounded-2xl text-[1.75rem] font-semibold transition-all duration-100 ease-out active:scale-95 shadow-sm select-none flex items-center justify-center touch-manipulation';

// Small desktop-only keyboard hint badge shown in a key's corner
const kbdHint =
  'hidden [@media(pointer:fine)]:block absolute top-1.5 right-2 text-[10px] font-mono font-normal text-muted-foreground/80 leading-none';

interface Key {
  label: React.ReactNode;
  aria: string;
  onClick: () => void;
  className?: string;
  hint?: string;
  hintLabel?: string;
}

export default function FloatingCalculator() {
  const [open, setOpen] = useState(false);
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('');
  const [flash, setFlash] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [pressed, setPressed] = useState<number | null>(null);
  const pressTimer = useRef<number | undefined>(undefined);

  const buzz = () => {
    try { navigator.vibrate?.(8); } catch { /* ignore */ }
  };

  const press = (k: Key, i: number) => {
    buzz();
    setPressed(i);
    window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => setPressed(null), 120);
    k.onClick();
  };

  const append = (v: string) => setExpr(e => (e + v).slice(0, 40));
  const clear = () => { setExpr(''); setResult(''); };
  const back = () => setExpr(e => e.slice(0, -1));

  const evaluate = () => {
    if (!expr.trim()) return;
    try {
      const safe = expr.replace(/[^0-9+\-*/.() %]/g, '').replace(/%/g, '/100');
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${safe})`)();
      if (typeof val === 'number' && isFinite(val)) {
        const out = String(Number(val.toFixed(6)));
        setResult(out);
        setHistory(h => [`${expr} = ${out}`, ...h].slice(0, 4));
        setFlash(true);
        setTimeout(() => setFlash(false), 250);
      } else setResult('Error');
    } catch { setResult('Error'); }
  };

  // Physical keyboard support
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9+\-*/.()%]$/.test(e.key)) {
        append(e.key);
        buzz();
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        evaluate();
        setPressed(18);
        buzz();
        setTimeout(() => setPressed(null), 120);
      } else if (e.key === 'Backspace') {
        back();
        buzz();
        setPressed(1);
        setTimeout(() => setPressed(null), 120);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expr]);

  const num = 'bg-card/80 border border-border/60 hover:bg-muted/60 backdrop-blur';
  const op = 'bg-primary/12 text-primary hover:bg-primary/20';

  const keys: Key[] = [
    { label: 'AC', aria: 'Clear all', onClick: clear, className: 'bg-[#065F46]/15 text-[#065F46] dark:bg-[#34D399]/15 dark:text-[#34D399] hover:bg-[#065F46]/25 text-2xl' },
    { label: <Delete className="w-7 h-7" strokeWidth={2.25} />, aria: 'Backspace', onClick: back, className: 'bg-muted/70 hover:bg-muted', hint: '⌫' },
    { label: '%', aria: 'Percent', onClick: () => append('%'), className: op, hint: '%' },
    { label: '÷', aria: 'Divide', onClick: () => append('/'), className: op, hint: '/' },
    { label: '7', aria: 'Seven', onClick: () => append('7'), className: num },
    { label: '8', aria: 'Eight', onClick: () => append('8'), className: num },
    { label: '9', aria: 'Nine', onClick: () => append('9'), className: num },
    { label: '×', aria: 'Multiply', onClick: () => append('*'), className: op, hint: '*' },
    { label: '4', aria: 'Four', onClick: () => append('4'), className: num },
    { label: '5', aria: 'Five', onClick: () => append('5'), className: num },
    { label: '6', aria: 'Six', onClick: () => append('6'), className: num },
    { label: '−', aria: 'Subtract', onClick: () => append('-'), className: op, hint: '-' },
    { label: '1', aria: 'One', onClick: () => append('1'), className: num },
    { label: '2', aria: 'Two', onClick: () => append('2'), className: num },
    { label: '3', aria: 'Three', onClick: () => append('3'), className: num },
    { label: '+', aria: 'Add', onClick: () => append('+'), className: op, hint: '+' },
    { label: '0', aria: 'Zero', onClick: () => append('0'), className: cn(num, 'col-span-2') },
    { label: '.', aria: 'Decimal point', onClick: () => append('.'), className: num, hint: '.' },
    {
      label: '=',
      aria: 'Equals',
      onClick: evaluate,
      className: 'bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-lg shadow-primary/30 text-3xl',
      hint: 'Enter',
      hintLabel: 'text-primary-foreground/80',
    },
  ];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Open calculator"
        className="group fixed z-40 right-4 bottom-24 w-14 h-14 rounded-full bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-xl shadow-primary/30 flex items-center justify-center active:scale-90 transition-all duration-300 hover:shadow-2xl hover:-translate-y-0.5"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <span className="absolute inset-0 rounded-full bg-primary/30 animate-ping opacity-0 group-hover:opacity-60" />
        <CalcIcon className="w-6 h-6 transition-transform duration-300 group-hover:rotate-12" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-w-sm rounded-[28px] p-4 border-border/50 bg-card/95 backdrop-blur-2xl shadow-2xl [&>button.absolute]:hidden"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-primary/12 flex items-center justify-center">
                <CalcIcon className="w-4 h-4 text-primary" />
              </div>
              <p className="text-sm font-bold">Calculator</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close calculator"
              className="w-10 h-10 min-w-11 min-h-11 rounded-full bg-gradient-to-br from-[#065F46] to-[#10B981] text-white shadow-lg shadow-[#10B981]/30 flex items-center justify-center transition-all active:scale-90 hover:brightness-110"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="rounded-3xl bg-gradient-to-br from-muted/60 to-muted/20 border border-border/40 p-4 mb-3 min-h-[140px] flex flex-col justify-end overflow-hidden"
            role="status"
            aria-label="Calculator display"
          >
            {history.length > 0 && (
              <p className="text-right text-xs text-muted-foreground/70 truncate mb-1" aria-label="Last calculation">{history[0]}</p>
            )}
            <p className="text-right text-2xl font-semibold text-muted-foreground truncate" aria-label="Expression">{expr || '0'}</p>
            <p
              aria-live="polite"
              aria-label="Result"
              className={cn(
                'text-right text-5xl font-extrabold truncate transition-all duration-200 leading-tight',
                flash ? 'scale-105 text-primary' : 'scale-100',
              )}
            >
              {result || '\u00A0'}
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2.5" role="group" aria-label="Keypad">
            {keys.map((k, i) => (
              <button
                key={i}
                aria-label={k.aria}
                onPointerDown={(e) => { e.preventDefault(); press(k, i); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(k, i); } }}
                className={cn(btnBase, k.className, pressed === i && 'scale-95 brightness-110')}
                style={{ animation: `fade-in 0.25s ease-out ${i * 12}ms both` }}
              >
                {k.hint && <span className={cn(kbdHint, k.hintLabel)}>{k.hint}</span>}
                {k.label}
              </button>
            ))}
          </div>

          <p className="hidden [@media(pointer:fine)]:block text-center text-[11px] text-muted-foreground mt-3">
            Keyboard: type numbers · <span className="font-mono">Enter</span> equals · <span className="font-mono">⌫</span> delete · <span className="font-mono">Esc</span> close
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
