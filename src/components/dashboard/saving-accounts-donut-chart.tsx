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
import { formatIDR } from "@/lib/utils";

ChartJS.register(ArcElement, Tooltip);

export interface SavingAccountDonutItem {
  id: string;
  name: string;
  amount: number;
  color: string;
}

interface SavingAccountsDonutChartProps {
  items: SavingAccountDonutItem[];
}

export function SavingAccountsDonutChart({
  items,
}: SavingAccountsDonutChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const positiveItems = React.useMemo(
    () =>
      items
        .filter((i) => i.amount > 0)
        .sort((a, b) => b.amount - a.amount),
    [items]
  );

  const total = React.useMemo(
    () => positiveItems.reduce((sum, i) => sum + i.amount, 0),
    [positiveItems]
  );

  const data = React.useMemo(
    () => ({
      labels: positiveItems.map((i) => i.name),
      datasets: [
        {
          data: positiveItems.map((i) => i.amount),
          backgroundColor: positiveItems.map((i) => i.color),
          borderColor: isDark ? "#161B16" : "#FDFBF6",
          borderWidth: 2,
          hoverOffset: 4,
        },
      ],
    }),
    [positiveItems, isDark]
  );

  const options = React.useMemo<ChartOptions<"doughnut">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: "66%",
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? "#1C241C" : "#161916",
          titleColor: "#F2F5F0",
          bodyColor: "#E5ECE2",
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.raw ?? 0);
              const pct = total > 0 ? Math.round((val / total) * 1000) / 10 : 0;
              return ` ${ctx.label}: ${formatIDR(val)} (${pct}%)`;
            },
          },
        },
      },
    }),
    [isDark, total]
  );

  if (positiveItems.length === 0) {
    return (
      <div className="h-[130px] flex items-center justify-center text-xs text-[var(--text-muted)]">
        Belum ada saldo wadah tabungan.
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative h-[126px] w-[126px] shrink-0">
        <Doughnut data={data} options={options} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="font-display text-xs font-bold text-[var(--text-primary)] tabular-nums leading-tight">
            {formatIDR(total, true)}
          </span>
          <span className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">
            Per wadah
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        {positiveItems.map((item) => {
          const pct = total > 0 ? Math.round((item.amount / total) * 100) : 0;
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 text-[11px]"
              title={`${item.name}: ${formatIDR(item.amount)} (${pct}%)`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-[var(--text-secondary)] truncate privacy-blur">
                  {item.name}
                </span>
              </span>
              <span className="font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                {formatIDR(item.amount, true)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
