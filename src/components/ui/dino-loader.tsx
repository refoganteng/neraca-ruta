"use client";

import * as React from "react";

interface DinoLoaderProps {
  message?: string;
}

export function DinoLoader({
  message = "Sabar ya, Kak! Dino bantu loading dulu...",
}: DinoLoaderProps) {
  return (
    <div className="min-h-[60vh] w-full flex flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <div className="relative flex items-center justify-center">
        {/* Soft warm halo */}
        <div
          aria-hidden="true"
          className="absolute h-24 w-24 rounded-full bg-[var(--accent-tint)] animate-pulse"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/favicon.webp?v=2"
          alt="Dino NERUTA sedang memuat"
          width={88}
          height={88}
          className="relative h-20 w-20 sm:h-22 sm:w-22 object-contain animate-bounce [animation-duration:1.4s]"
        />
      </div>

      <div className="space-y-1.5">
        <p className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
          {message}
        </p>
        <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-fill)] animate-pulse" />
          <span className="h-2 w-2 rounded-full bg-[var(--saving-fill)] animate-pulse [animation-delay:200ms]" />
          <span className="h-2 w-2 rounded-full bg-[var(--expense-fill)] animate-pulse [animation-delay:400ms]" />
        </div>
      </div>
    </div>
  );
}
