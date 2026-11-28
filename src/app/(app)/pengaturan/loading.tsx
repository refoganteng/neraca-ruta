import { Skeleton } from "@/components/ui/primitives";

export default function PengaturanLoading() {
  return (
    <div className="space-y-5 max-w-3xl" aria-busy="true" aria-label="Memuat pengaturan">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>

      <Skeleton className="h-32 w-full rounded-2xl" />

      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
        <Skeleton className="h-5 w-60" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    </div>
  );
}
