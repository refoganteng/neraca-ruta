"use client";

import * as React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { formatIDR } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
import type { ExpenseTrendData } from "@/lib/analytics";

ChartJS.register(
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip
);

interface ExpenseTrendChartProps {
  trend: ExpenseTrendData;
  selectedCategoryId: string; // "all" or category id
}

export function ExpenseTrendChart({
  trend,
  selectedCategoryId,
}: ExpenseTrendChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const activeCategory = React.useMemo(
    () => trend.categories.find((c) => c.id === selectedCategoryId) ?? null,
    [trend.categories, selectedCategoryId]
  );

  const activeSeries = activeCategory ? activeCategory.series : trend.totalSeries;
  const activeLabel = activeCategory ? activeCategory.name : "Total Pengeluaran";

  const chartData = React.useMemo(
    () => ({
      labels: trend.labels,
      datasets: [
        {
          label: activeLabel,
          data: activeSeries,
          borderColor: isDark ? "#F08A55" : "#E07A47",
          backgroundColor: isDark
            ? "rgba(240, 138, 85, 0.16)"
            : "rgba(224, 122, 71, 0.14)",
          fill: true,
          borderWidth: 2.25,
          pointRadius: 3.5,
          pointHoverRadius: 6,
          pointBackgroundColor: isDark ? "#F08A55" : "#E07A47",
          tension: 0.32,
        },
      ],
    }),
    [trend.labels, activeLabel, activeSeries, isDark]
  );

  const lastValueLabelPlugin = React.useMemo<Plugin<"line">>(
    () => ({
      id: "lastValueLabelExpense",
      afterDatasetsDraw(chart) {
        const meta = chart.getDatasetMeta(0);
        if (!meta?.data?.length) return;
        const lastIdx = meta.data.length - 1;
        const pt = meta.data[lastIdx];
        const rawVal = Number(chart.data.datasets[0].data[lastIdx] ?? 0);
        const labelText = formatIDR(rawVal, true);

        const ctx = chart.ctx;
        ctx.save();
        ctx.font = "600 11px var(--font-dm-sans), system-ui, sans-serif";
        ctx.fillStyle = isDark ? "#FDBA74" : "#9A3412";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(labelText, pt.x + 6, pt.y - 10);
        ctx.restore();
      },
    }),
    [isDark]
  );

  const options = React.useMemo<ChartOptions<"line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 28, right: 10 },
      },
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? "#1E241E" : "#FFFFFF",
          titleColor: isDark ? "#F2F5F0" : "#161916",
          bodyColor: isDark ? "#B8C2B6" : "#4E554E",
          borderColor: isDark ? "#2B332B" : "#E4E7E0",
          borderWidth: 1,
          padding: 12,
          cornerRadius: 12,
          callbacks: {
            label(ctx) {
              return ` ${ctx.dataset.label}: ${formatIDR(Number(ctx.parsed.y ?? 0))}`;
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
          beginAtZero: true,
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
    <div className="h-full min-h-[320px] w-full">
      <Line
        key={`${selectedCategoryId}-${theme}`}
        data={chartData}
        options={options}
        plugins={[lastValueLabelPlugin]}
      />
    </div>
  );
}
