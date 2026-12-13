import { useState, useRef } from 'react';
import { Camera, Upload, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency, CURRENCIES } from '@/contexts/CurrencyContext';
import { toast } from 'sonner';
import type { SalaryBudget, IncomingRow, OutgoingRow } from '@/hooks/useBudgetData';

const PAYMENT_METHODS = ['Cash', 'Card', 'UPI', 'Bank Transfer'];

interface LineItem { name: string; quantity?: number; price: number; }
interface ExtractedData {
  merchant_name: string; date?: string; total_amount: number; discount_amount?: number;
  tax_amount?: number; payment_method?: string; category?: string; line_items?: LineItem[];
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  categories: SalaryBudget[];
  incomingRows: IncomingRow[];
  outgoingRows: OutgoingRow[];
  inline?: boolean;
  onSave: (data: {
    category_id: string | null; category_name: string; date: string;
    amount: number; payment_method: string; notes: string | null; receipt_image_url: string | null;
    deduct_from_id: string | null; deduct_from_name: string | null;
    to_be_paid_id: string | null; to_be_paid_name: string | null;
  }) => void;
}

export default function ReceiptScanner({ open, onOpenChange, categories, incomingRows, outgoingRows, inline, onSave }: Props) {
  const { user } = useAuth();
  const { currency, formatAmount } = useCurrency();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'pick' | 'scanning' | 'confirm'>('pick');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [extracted, setExtracted] = useState<ExtractedData | null>(null);
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [form, setForm] = useState({
    category_id: '', category_name: '', date: '', amount: '', discount: '0',
    payment_method: 'Cash', notes: '', tx_currency: '',
    deduct_from_id: '', deduct_from_name: '',
    to_be_paid_id: '', to_be_paid_name: '',
  });

  const reset = () => {
    setStep('pick'); setImagePreview(null); setImageFile(null); setExtracted(null); setLineItems([]);
    setForm({
      category_id: '', category_name: '', date: '', amount: '', discount: '0', payment_method: 'Cash',
      notes: '', tx_currency: '', deduct_from_id: '', deduct_from_name: '', to_be_paid_id: '', to_be_paid_name: '',
    });
  };

  const handleFile = async (file: File) => {
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
    setStep('scanning');

    try {
      const base64 = await fileToBase64(file);
      const { data, error } = await supabase.functions.invoke('scan-receipt', {
        body: { imageBase64: base64, mimeType: file.type },
      });
      if (error) throw error;
      setExtracted(data);
      setLineItems(data.line_items || []);

      const matchedCat = categories.find(c => c.source.toLowerCase() === (data.category || '').toLowerCase());
      setForm({
        category_id: matchedCat?.id || '', category_name: matchedCat?.source || data.category || '',
        date: data.date || new Date().toISOString().split('T')[0], amount: String(data.total_amount || 0),
        discount: String(data.discount_amount || 0),
        payment_method: PAYMENT_METHODS.includes(data.payment_method) ? data.payment_method : 'Cash',
        notes: data.merchant_name || '', tx_currency: currency.code,
        deduct_from_id: '', deduct_from_name: '', to_be_paid_id: '', to_be_paid_name: '',
      });
      setStep('confirm');
    } catch (err: any) {
      toast.error(err.message || 'Failed to scan receipt');
      setStep('pick');
    }
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const removeLineItem = (index: number) => {
    const newItems = lineItems.filter((_, i) => i !== index);
    setLineItems(newItems);
    setForm(f => ({ ...f, amount: String(newItems.reduce((s, item) => s + item.price, 0)) }));
  };
  const updateLineItem = (index: number, field: keyof LineItem, value: string) => {
    const updated = [...lineItems];
    if (field === 'price') updated[index] = { ...updated[index], price: Number(value) };
    else if (field === 'name') updated[index] = { ...updated[index], name: value };
    setLineItems(updated);
    setForm(f => ({ ...f, amount: String(updated.reduce((s, item) => s + item.price, 0)) }));
  };

  const handleDeductFrom = (id: string) => {
    if (id === 'none') { setForm(f => ({ ...f, deduct_from_id: '', deduct_from_name: '' })); return; }
    const r = incomingRows.find(x => x.id === id);
    setForm(f => ({ ...f, deduct_from_id: id, deduct_from_name: r?.source || '' }));
  };
  const handleToBePaid = (id: string) => {
    if (id === 'none') { setForm(f => ({ ...f, to_be_paid_id: '', to_be_paid_name: '' })); return; }
    const r = outgoingRows.find(x => x.id === id);
    setForm(f => ({ ...f, to_be_paid_id: id, to_be_paid_name: r?.category || '' }));
  };

  const handleConfirm = async () => {
    let receiptUrl: string | null = null;
    if (imageFile && user) {
      const path = `${user.id}/${Date.now()}_${imageFile.name}`;
      const { error } = await supabase.storage.from('receipts').upload(path, imageFile);
      if (!error) {
        const { data: urlData } = await supabase.storage.from('receipts').createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
        receiptUrl = urlData?.signedUrl ?? null;
      }
    }

    const finalAmount = Number(form.amount) - Number(form.discount || 0);
    onSave({
      category_id: form.category_id || null, category_name: form.category_name,
      date: form.date, amount: Number(finalAmount.toFixed(3)),
      payment_method: form.payment_method, notes: form.notes || null, receipt_image_url: receiptUrl,
      deduct_from_id: form.deduct_from_id || null, deduct_from_name: form.deduct_from_name || null,
      to_be_paid_id: form.to_be_paid_id || null, to_be_paid_name: form.to_be_paid_name || null,
    });
    onOpenChange(false); reset();
    toast.success('Transaction added from receipt!');
  };

  const handleCategoryChange = (catId: string) => {
    const cat = categories.find(c => c.id === catId);
    setForm(f => ({ ...f, category_id: catId, category_name: cat?.source || '' }));
  };

  const txCurrencyInfo = CURRENCIES.find(c => c.code === (form.tx_currency || currency.code)) || currency;

  const body = (
    <>
      {step === 'pick' && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Choose how to capture your receipt:</p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="h-24 flex-col gap-2 transition-all active:scale-95" onClick={() => cameraRef.current?.click()}>
                <Camera className="w-6 h-6 text-primary" />
                <span className="text-xs">Take Photo</span>
              </Button>
              <Button variant="outline" className="h-24 flex-col gap-2 transition-all active:scale-95" onClick={() => fileRef.current?.click()}>
                <Upload className="w-6 h-6 text-primary" />
                <span className="text-xs">Upload Image</span>
              </Button>
            </div>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
            <input ref={fileRef} type="file" accept="image/*" className="hidden"
              onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </div>
        )}

        {step === 'scanning' && (
          <div className="flex flex-col items-center gap-4 py-8">
            {imagePreview && <img src={imagePreview} alt="Receipt" className="w-40 h-auto rounded-lg border" />}
            <div className="flex items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">AI is scanning your receipt...</span>
            </div>
          </div>
        )}

        {step === 'confirm' && (
          <form onSubmit={e => { e.preventDefault(); handleConfirm(); }} className="space-y-3">
            {imagePreview && (
              <div className="flex justify-center">
                <img src={imagePreview} alt="Receipt" className="w-24 h-auto rounded-lg border" />
              </div>
            )}

            {lineItems.length > 0 && (
              <div className="bg-muted/50 rounded-lg p-2 text-xs space-y-1 max-h-40 overflow-y-auto">
                <p className="font-semibold text-foreground mb-1">Items:</p>
                {lineItems.map((item, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input value={item.name} onChange={e => updateLineItem(i, 'name', e.target.value)} className="h-6 text-xs flex-1" />
                    <Input type="number" value={item.price} onChange={e => updateLineItem(i, 'price', e.target.value)} className="h-6 text-xs w-20 text-right" />
                    <span className="text-[10px] text-muted-foreground">{txCurrencyInfo.symbol}</span>
                    <button type="button" onClick={() => removeLineItem(i)} className="text-destructive hover:text-destructive/80 active:scale-90 transition-all">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-foreground">Category</label>
              <Select value={form.category_id} onValueChange={handleCategoryChange}>
                <SelectTrigger><SelectValue placeholder={form.category_name || 'Select category'} /></SelectTrigger>
                <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id}>{c.source}</SelectItem>)}</SelectContent>
              </Select>
              {extracted?.category && (
                <p className="text-xs text-primary mt-1">AI suggests: "{extracted.category}"</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm font-medium text-foreground">Date</label>
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} required />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Amount ({txCurrencyInfo.symbol})</label>
                <Input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required min="0" step="0.001" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-sm font-medium text-foreground">Discount ({txCurrencyInfo.symbol})</label>
                <Input type="number" value={form.discount} onChange={e => setForm(f => ({ ...f, discount: e.target.value }))} min="0" />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Payment</label>
                <Select value={form.payment_method} onValueChange={v => setForm(f => ({ ...f, payment_method: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PAYMENT_METHODS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Currency</label>
                <Select value={form.tx_currency || currency.code} onValueChange={v => setForm(f => ({ ...f, tx_currency: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map(c => <SelectItem key={c.code} value={c.code}>{c.symbol} {c.code}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Deducting From <span className="text-xs text-muted-foreground">(optional)</span></label>
              <Select value={form.deduct_from_id || 'none'} onValueChange={handleDeductFrom}>
                <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {incomingRows.map(r => <SelectItem key={r.id} value={r.id}>{r.source} ({formatAmount(Number(r.amount))})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">To Be Paid <span className="text-xs text-muted-foreground">(optional)</span></label>
              <Select value={form.to_be_paid_id || 'none'} onValueChange={handleToBePaid}>
                <SelectTrigger><SelectValue placeholder="Select outgoing" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {outgoingRows.map(r => <SelectItem key={r.id} value={r.id}>{r.category} ({formatAmount(Number(r.amount))})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Notes</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>

            <p className="text-xs text-muted-foreground">
              Final: {txCurrencyInfo.symbol}{(Number(form.amount) - Number(form.discount || 0)).toLocaleString('en-IN', { maximumFractionDigits: 3 })}
            </p>
            <Button type="submit" className="w-full">Confirm & Save</Button>
          </form>
        )}
    </>
  );

  if (inline) {
    return <div className="space-y-3">{body}</div>;
  }
  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>📷 Scan Receipt</DialogTitle></DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
