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

  // Average of the previous 11 completed months (excluding the last/current in-progress month)
  const { avg11, avgWindowCount, avgEndLabel } = React.useMemo(() => {
    const windowVals =
      activeSeries.length > 1 ? activeSeries.slice(0, -1) : activeSeries;
    const sum = windowVals.reduce((acc, v) => acc + Number(v || 0), 0);
    const avg = windowVals.length > 0 ? Math.round(sum / windowVals.length) : 0;
    const endLbl =
      trend.labels.length > 1
        ? trend.labels[trend.labels.length - 2]
        : trend.labels[0] ?? "";
    return {
      avg11: avg,
      avgWindowCount: windowVals.length,
      avgEndLabel: endLbl,
    };
  }, [activeSeries, trend.labels]);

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
          order: 1,
        },
        {
          label: `Rata-rata ${avgWindowCount} bln`,
          data: trend.labels.map(() => avg11),
          borderColor: isDark ? "#94A3B8" : "#64748B",
          backgroundColor: "transparent",
          borderDash: [6, 4],
          borderWidth: 1.75,
          fill: false,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointBackgroundColor: isDark ? "#94A3B8" : "#64748B",
          tension: 0,
          order: 0,
        },
      ],
    }),
    [trend.labels, activeLabel, activeSeries, avg11, avgWindowCount, isDark]
  );

  const valueLabelsPlugin = React.useMemo<Plugin<"line">>(
    () => ({
      id: "expenseTrendLabels",
      afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        ctx.save();

        // 1. Last month actual value label (right side)
        const meta = chart.getDatasetMeta(0);
        if (meta?.data?.length) {
          const lastIdx = meta.data.length - 1;
          const pt = meta.data[lastIdx];
          const rawVal = Number(chart.data.datasets[0].data[lastIdx] ?? 0);
          const labelText = formatIDR(rawVal, true);

          ctx.font = "600 11px var(--font-dm-sans), system-ui, sans-serif";
          ctx.fillStyle = isDark ? "#FDBA74" : "#9A3412";
          ctx.textAlign = "right";
          ctx.textBaseline = "bottom";
          ctx.fillText(labelText, pt.x + 6, pt.y - 10);
        }

        // 2. 11-month average reference label (left side of dashed line)
        const avgMeta = chart.getDatasetMeta(1);
        if (avg11 > 0 && avgMeta?.data?.length) {
          const firstPt = avgMeta.data[0];
          const avgText = `Avg: ${formatIDR(avg11, true)}`;
          const labelY = Math.max(chart.chartArea.top + 12, firstPt.y - 6);

          ctx.font = "600 10.5px var(--font-dm-sans), system-ui, sans-serif";
          ctx.fillStyle = isDark ? "#CBD5E1" : "#475569";
          ctx.textAlign = "left";
          ctx.textBaseline = "bottom";
          ctx.fillText(avgText, chart.chartArea.left + 4, labelY);
        }

        ctx.restore();
      },
    }),
    [isDark, avg11]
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
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full bg-[var(--expense-fill)] shrink-0"
          />
          <span className="privacy-blur">{activeLabel}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-4 border-t-2 border-dashed border-slate-500 dark:border-slate-400 shrink-0"
          />
          <span>
            Rata-rata {avgWindowCount} bln
            {avgEndLabel ? ` (s.d. ${avgEndLabel})` : ""}:{" "}
            <strong className="font-semibold text-[var(--text-primary)] tabular-nums">
              {formatIDR(avg11)}
            </strong>
          </span>
        </span>
      </div>

      <div className="flex-1 min-h-[296px] w-full">
        <Line
          key={`${selectedCategoryId}-${avg11}-${theme}`}
          data={chartData}
          options={options}
          plugins={[valueLabelsPlugin]}
        />
      </div>
    </div>
  );
}
