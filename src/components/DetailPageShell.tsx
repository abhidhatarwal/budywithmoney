import { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';

interface Props {
  title: string;
  children: ReactNode;
  closeTo?: string;
  rightSlot?: ReactNode;
}

export default function DetailPageShell({ title, children, closeTo = '/', rightSlot }: Props) {
  const nav = useNavigate();
  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-border/40">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-3 py-3">
          <button onClick={() => nav(-1)} className="p-2 -ml-2 rounded-full hover:bg-muted/60 active:scale-90 transition">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-semibold truncate flex-1 text-center px-2 bg-gradient-to-r from-[#065F46] via-[#10B981] to-[#34D399] dark:from-[#34D399] dark:to-[#10B981] bg-clip-text text-transparent">
            {title}
          </h1>
          <div className="flex items-center gap-1">
            {rightSlot}
            <button onClick={() => nav(closeTo)} className="p-2 -mr-2 rounded-full hover:bg-muted/60 active:scale-90 transition">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">{children}</div>
    </div>
  );
}
