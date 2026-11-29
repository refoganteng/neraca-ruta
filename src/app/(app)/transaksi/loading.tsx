import { Skeleton } from "@/components/ui/primitives";

export default function TransaksiLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat riwayat transaksi">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-10 w-36" />
        </div>
      </div>

      {/* 3 Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>

      {/* Tabs + Date Chips */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <Skeleton className="h-10 w-80 rounded-xl" />
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-16 rounded-full" />
        </div>
      </div>

      {/* Filter Card */}
      <Skeleton className="h-20 w-full rounded-2xl" />

      {/* Table Rows */}
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3">
        <Skeleton className="h-9 w-full" />
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
        <div className="pt-2 flex items-center justify-between">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-8 w-48" />
        </div>
      </div>
    </div>
  );
}
