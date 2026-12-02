"use client";

import * as React from "react";
import { DINO_LOADER_DATA_URI } from "@/lib/dino-data-uri";

interface DinoLoaderProps {
  message?: string;
}

function DinoEggIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Warm cream dino egg shell */}
      <path
        d="M14 2C8.4 2 3.5 11.2 3.5 19.6C3.5 26 8 30 14 30C20 30 24.5 26 24.5 19.6C24.5 11.2 19.6 2 14 2Z"
        fill="#FDFBF6"
        stroke="#3F6212"
        strokeWidth="2.2"
      />
      {/* Dino spots */}
      <circle cx="10.2" cy="14.5" r="2.3" fill="#7CB518" />
      <circle cx="18.2" cy="18.8" r="2.7" fill="#7CB518" />
      <circle cx="11.5" cy="23.5" r="1.8" fill="#EAB308" />
      <circle cx="16.5" cy="10.5" r="1.4" fill="#3F6212" />
      {/* Cute tiny zigzag crack accent */}
      <path
        d="M7.5 19.5L10 18L12.3 20.2L15 18.2"
        stroke="#3F6212"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.45"
      />
    </svg>
  );
}

export function DinoLoader({
  message = "Sabar ya, Kak! Dino bantu loading dulu...",
}: DinoLoaderProps) {
  return (
    <div
      className="min-h-[60vh] w-full flex flex-col items-center justify-center gap-5 px-4 py-12 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center">
        {/* Soft warm halo */}
        <div
          aria-hidden="true"
          className="absolute h-24 w-24 rounded-full bg-[var(--accent-tint)] animate-pulse"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={DINO_LOADER_DATA_URI}
          alt=""
          aria-hidden="true"
          width={88}
          height={88}
          loading="eager"
          decoding="sync"
          className="relative h-20 w-20 sm:h-22 sm:w-22 object-contain animate-bounce [animation-duration:1.4s]"
        />
      </div>

      <div className="w-full max-w-[260px] space-y-3">
        <p className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
          {message}
        </p>

        {/* Dino Egg Loading Bar */}
        <div className="relative pt-1.5" aria-hidden="true">
          <div className="relative h-3.5 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5 shadow-inner">
            <div
              className="relative h-full rounded-full bg-gradient-to-r from-[var(--accent-solid)] via-[var(--accent-fill)] to-[#A3E635]"
              style={{
                animation: "dinoBarFill 2.2s ease-in-out infinite",
              }}
            >
              {/* Spotted Dino Egg riding the loading bar */}
              <span
                className="absolute -right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-6 items-center justify-center drop-shadow-xs"
              >
                <DinoEggIcon
                  className="h-6 w-5 [animation:dinoEggWobble_0.75s_ease-in-out_infinite]"
                />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
