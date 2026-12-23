import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Save, X } from 'lucide-react';

interface EditField {
  key: string;
  label: string;
  type?: string;
  placeholder?: string;
}

interface EditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  fields: EditField[];
  values: Record<string, string>;
  onSave: (values: Record<string, string>) => void;
  currentValues?: Record<string, string>;
}

export default function EditDialog({ open, onOpenChange, title, fields, values, onSave, currentValues }: EditDialogProps) {
  const [form, setForm] = useState<Record<string, string>>(values);

  useEffect(() => {
    setForm(values);
  }, [values, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-2xl bg-gradient-to-br from-card via-card to-primary/5 border-0 shadow-2xl backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold bg-gradient-to-r from-[#065F46] to-[#10B981] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {fields.map(field => (
            <div key={field.key} className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">{field.label}</label>
              {currentValues && currentValues[field.key] !== undefined && (
                <p className="text-xs text-muted-foreground">Current: {currentValues[field.key]}</p>
              )}
              <Input
                type={field.type || 'text'}
                value={form[field.key] || ''}
                onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                placeholder={field.placeholder}
                className="h-10 rounded-xl border-border/50 bg-background/80 backdrop-blur-sm transition-all duration-200 focus:ring-2 focus:ring-primary/30"
                step={field.type === 'number' ? '0.001' : undefined}
              />
            </div>
          ))}
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1 gap-2 rounded-xl bg-gradient-to-r from-[#065F46] to-[#10B981] hover:opacity-95 text-white transition-all duration-300 active:scale-95">
              <Save className="w-4 h-4" /> Save
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl transition-all duration-300 active:scale-95">
              <X className="w-4 h-4" />
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
