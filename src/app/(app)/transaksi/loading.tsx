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
          <Skeleton className="h-10 w-36" />
        </div>
      </div>

      {/* 3 Summary KPIs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>

      {/* Tabs + Date Chips */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <Skeleton className="h-10 w-80 rounded-xl" />
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-16 rounded-full" />
        </div>
      </div>

      {/* Filter Bar */}
      <Skeleton className="h-16 w-full rounded-2xl" />

      {/* Table Rows */}
      <div className="space-y-2.5">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
