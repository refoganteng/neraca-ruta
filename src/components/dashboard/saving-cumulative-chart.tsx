"use client";

import * as React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Chart } from "react-chartjs-2";
import { formatIDR } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
import type { CumulativeSavingsData } from "@/lib/analytics";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  BarElement,
  LineElement,
  PointElement,
  Tooltip
);

interface SavingCumulativeChartProps {
  data: CumulativeSavingsData;
  selectedGoalId: string; // "all" or goal id
}

export function SavingCumulativeChart({
  data,
  selectedGoalId,
}: SavingCumulativeChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const activeAllocation = React.useMemo(
    () => data.allocations.find((a) => a.id === selectedGoalId) ?? null,
    [data.allocations, selectedGoalId]
  );

  const activeSeries = activeAllocation
    ? activeAllocation.series
    : data.totalSeries;
  const activeLabel = activeAllocation
    ? activeAllocation.name
    : "Total Tabungan";

  const chartData = React.useMemo<ChartData<"bar" | "line">>(
    () => ({
      labels: data.labels,
      datasets: [
        {
          type: "line" as const,
          label: `Tren ${activeLabel}`,
          data: activeSeries,
          borderColor: isDark ? "#A3E635" : "#3F6212",
          backgroundColor: isDark ? "#A3E635" : "#3F6212",
          borderWidth: 2.25,
          pointRadius: 3.5,
          pointHoverRadius: 5.5,
          tension: 0.3,
          order: 0,
        },
        {
          type: "bar" as const,
          label: activeLabel,
          data: activeSeries,
          backgroundColor: isDark
            ? "rgba(250, 204, 21, 0.38)"
            : "rgba(234, 179, 8, 0.45)",
          borderColor: isDark ? "#FACC15" : "#CA8A04",
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 32,
          order: 1,
        },
      ],
    }),
    [data.labels, activeLabel, activeSeries, isDark]
  );

  const lastValueLabelPlugin = React.useMemo<Plugin<"bar" | "line">>(
    () => ({
      id: "lastValueLabelSaving",
      afterDatasetsDraw(chart) {
        const meta = chart.getDatasetMeta(0); // line dataset
        if (!meta?.data?.length) return;
        const lastIdx = meta.data.length - 1;
        const pt = meta.data[lastIdx];
        const rawVal = Number(chart.data.datasets[0].data[lastIdx] ?? 0);
        const labelText = formatIDR(rawVal, true);

        const ctx = chart.ctx;
        ctx.save();
        ctx.font = "600 11px var(--font-dm-sans), system-ui, sans-serif";
        ctx.fillStyle = isDark ? "#F2F5F0" : "#161916";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(labelText, pt.x + 6, pt.y - 10);
        ctx.restore();
      },
    }),
    [isDark]
  );

  const options = React.useMemo<ChartOptions<"bar" | "line">>(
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
          filter(item) {
            return item.datasetIndex === 1;
          },
          callbacks: {
            label(ctx) {
              return ` ${activeLabel}: ${formatIDR(Number(ctx.parsed.y ?? 0))}`;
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
    [isDark, activeLabel]
  );

  return (
    <div className="h-full min-h-[320px] w-full">
      <Chart
        key={`${selectedGoalId}-${theme}`}
        type="bar"
        data={chartData}
        options={options}
        plugins={[lastValueLabelPlugin]}
      />
    </div>
  );
}
