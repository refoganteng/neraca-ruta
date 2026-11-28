"use client";

import * as React from "react";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { useTheme } from "@/components/theme-provider";

ChartJS.register(ArcElement, Tooltip);

interface SavingGaugeChartProps {
  savingRate: number;
}

export function SavingGaugeChart({ savingRate }: SavingGaugeChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const clamped = Math.max(0, Math.min(100, Math.round(savingRate)));

  const data = React.useMemo(
    () => ({
      labels: ["Ditabung", "Sisa"],
      datasets: [
        {
          data: [clamped, 100 - clamped],
          backgroundColor: [
            clamped >= 20
              ? isDark
                ? "#84CC16"
                : "#7CB518"
              : clamped >= 10
                ? "#EAB308"
                : "#E07A47",
            isDark ? "#262E26" : "#EFF1EC",
          ],
          borderWidth: 0,
          borderRadius: 8,
        },
      ],
    }),
    [clamped, isDark]
  );

  const options = React.useMemo<ChartOptions<"doughnut">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      rotation: -90,
      circumference: 180,
      cutout: "76%",
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
      },
    }),
    []
  );

  return (
    <div className="relative h-[130px] w-full max-w-[220px] mx-auto">
      <Doughnut data={data} options={options} />
      <div className="absolute inset-x-0 bottom-2 flex flex-col items-center">
        <span className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
          {clamped}%
        </span>
        <span className="text-[11px] text-[var(--text-muted)]">
          Rasio tabungan bulan ini
        </span>
      </div>
    </div>
  );
}
