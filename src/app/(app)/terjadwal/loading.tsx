import { Skeleton } from "@/components/ui/primitives";

export default function TerjadwalLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat transaksi terjadwal">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-10 w-40 rounded-xl" />
      </div>

      {/* 3 Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>

      {/* 3 Grouped Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, col) => (
          <div
            key={col}
            className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
