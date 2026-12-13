import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { useCurrency, CURRENCIES } from '@/contexts/CurrencyContext';
import type { Transaction } from '@/hooks/useBudgetData';
import { useState } from 'react';
import { Receipt, Calendar, CreditCard, Tag, FileText, Globe, Pencil, Trash2 } from 'lucide-react';

interface Props {
  transaction: Transaction | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
}

export default function TransactionDetailDialog({ transaction, open, onOpenChange, onEdit, onDelete }: Props) {
  const { formatAmount, currency } = useCurrency();
  const [viewCurrency, setViewCurrency] = useState(currency.code);

  if (!transaction) return null;

  const viewCurrencyInfo = CURRENCIES.find(c => c.code === viewCurrency) || currency;
  const RATES: Record<string, number> = { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0094, JPY: 1.79, AUD: 0.018, CAD: 0.016, AED: 0.044, SGD: 0.016, CHF: 0.011 };
  const convertedAmount = Number(transaction.amount) * (RATES[viewCurrency] || 1);
  const formattedConverted = new Intl.NumberFormat(viewCurrencyInfo.locale, {
    style: 'currency', currency: viewCurrency, maximumFractionDigits: 3,
  }).format(convertedAmount);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm w-[95vw] max-h-[88svh] overflow-y-auto rounded-3xl">
        <DialogHeader><DialogTitle>Transaction Details</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-primary/10 to-primary/5 rounded-2xl p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{formatAmount(Number(transaction.amount))}</p>
            {viewCurrency !== currency.code && (
              <p className="text-sm text-muted-foreground mt-1">≈ {formattedConverted}</p>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Tag className="w-4 h-4 text-muted-foreground" />
              <div><p className="text-xs text-muted-foreground">Category</p><p className="text-sm font-medium">{transaction.category_name}</p></div>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <div><p className="text-xs text-muted-foreground">Date</p><p className="text-sm font-medium">{transaction.date}</p></div>
            </div>
            <div className="flex items-center gap-3">
              <CreditCard className="w-4 h-4 text-muted-foreground" />
              <div><p className="text-xs text-muted-foreground">Payment Method</p><p className="text-sm font-medium">{transaction.payment_method}</p></div>
            </div>
            {transaction.notes && (
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-muted-foreground" />
                <div><p className="text-xs text-muted-foreground">Notes</p><p className="text-sm font-medium">{transaction.notes}</p></div>
              </div>
            )}
            {(transaction as any).receipt_image_url && (
              <div className="flex items-start gap-3">
                <Receipt className="w-4 h-4 text-muted-foreground mt-1" />
                <div><p className="text-xs text-muted-foreground">Receipt</p>
                  <img src={(transaction as any).receipt_image_url} alt="Receipt" className="w-24 h-auto rounded mt-1 border" />
                </div>
              </div>
            )}
          </div>

          <div className="border-t pt-3">
            <div className="flex items-center gap-2 mb-2">
              <Globe className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">View in another currency</span>
            </div>
            <Select value={viewCurrency} onValueChange={setViewCurrency}>
              <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CURRENCIES.map(c => (
                  <SelectItem key={c.code} value={c.code}>{c.symbol} {c.code}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {(onEdit || onDelete) && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              {onEdit && (
                <Button
                  onClick={() => onEdit(transaction)}
                  className="h-14 rounded-2xl gap-2 text-base font-semibold shadow-lg bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white border-0 active:scale-95 transition-all"
                >
                  <Pencil className="w-6 h-6" /> Edit
                </Button>
              )}
              {onDelete && (
                <Button
                  onClick={() => onDelete(transaction)}
                  className="h-14 rounded-2xl gap-2 text-base font-semibold shadow-lg bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white border-0 active:scale-95 transition-all"
                >
                  <Trash2 className="w-6 h-6" /> Delete
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
