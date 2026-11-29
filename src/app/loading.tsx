import { DinoLoader } from "@/components/ui/dino-loader";

export default function RootLoading() {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
      <DinoLoader />
    </main>
  );
}
