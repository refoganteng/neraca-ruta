import { Skeleton } from "@/components/ui/primitives";

export default function PengaturanLoading() {
  return (
    <div className="w-full space-y-5" aria-busy="true" aria-label="Memuat pengaturan">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>

      <Skeleton className="h-32 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
    </div>
  );
}
