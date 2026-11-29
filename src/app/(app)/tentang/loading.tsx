import { Skeleton } from "@/components/ui/primitives";

export default function TentangLoading() {
  return (
    <div className="max-w-3xl space-y-6" aria-busy="true" aria-label="Memuat tentang NERUTA">
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-4">
        <Skeleton className="h-16 w-44" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
    </div>
  );
}
