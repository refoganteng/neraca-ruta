import { Skeleton } from "@/components/ui/primitives";

export default function TentangLoading() {
  return (
    <div className="w-full space-y-6" aria-busy="true" aria-label="Memuat tentang NERUTA">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-80" />
      </div>

      <Skeleton className="h-48 w-full rounded-2xl" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    </div>
  );
}
