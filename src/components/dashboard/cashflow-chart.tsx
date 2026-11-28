"use client";

import * as React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { formatIDR } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
import type { MonthlySeriesPoint } from "@/types/database";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface CashflowChartProps {
  series: MonthlySeriesPoint[];
}

export function CashflowChart({ series }: CashflowChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const data = React.useMemo(
    () => ({
      labels: series.map((s) => s.label),
      datasets: [
        {
          label: "Pendapatan",
          data: series.map((s) => s.income),
          backgroundColor: isDark ? "#84CC16" : "#7CB518",
          borderRadius: 6,
          maxBarThickness: 24,
        },
        {
          label: "Tabungan",
          data: series.map((s) => s.saving),
          backgroundColor: isDark ? "#FACC15" : "#EAB308",
          borderRadius: 6,
          maxBarThickness: 24,
        },
        {
          label: "Pengeluaran",
          data: series.map((s) => s.expense),
          backgroundColor: isDark ? "#F08A55" : "#E07A47",
          borderRadius: 6,
          maxBarThickness: 24,
        },
      ],
    }),
    [series, isDark]
  );

  const options = React.useMemo<ChartOptions<"bar">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: isDark ? "#1E241E" : "#FFFFFF",
          titleColor: isDark ? "#F2F5F0" : "#161916",
          bodyColor: isDark ? "#B8C2B6" : "#4E554E",
          borderColor: isDark ? "#2B332B" : "#E4E7E0",
          borderWidth: 1,
          padding: 12,
          cornerRadius: 12,
          displayColors: true,
          callbacks: {
            label(ctx) {
              const val = Number(ctx.parsed.y ?? 0);
              return ` ${ctx.dataset.label}: ${formatIDR(val)}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: isDark ? "#8E9A8C" : "#636A63",
            font: { size: 11 },
          },
        },
        y: {
          border: { display: false },
          grid: {
            color: isDark ? "#232A23" : "#EFF1EC",
          },
          ticks: {
            color: isDark ? "#8E9A8C" : "#636A63",
            font: { size: 11 },
            callback(value) {
              return formatIDR(Number(value), true);
            },
          },
        },
      },
    }),
    [isDark]
  );

  return (
    <div className="h-[240px] w-full">
      <Bar data={data} options={options} />
    </div>
  );
}
