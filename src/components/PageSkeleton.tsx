import { Skeleton } from '@/components/ui/skeleton';

export default function PageSkeleton({ fullscreen = false }: { fullscreen?: boolean }) {
  return (
    <div className={fullscreen ? 'min-h-screen bg-background px-4 py-6' : 'py-1'}>
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-7 w-36 rounded-xl" />
            <Skeleton className="h-4 w-24 rounded-full" />
          </div>
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>

        <Skeleton className="h-24 w-full rounded-3xl" />

        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>

        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    </div>
  );
}
