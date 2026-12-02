"use client";

import * as React from "react";
import { Check } from "lucide-react";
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
  Legend,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Chart } from "react-chartjs-2";
import { cn, formatIDR } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
import type { MonthlySeriesPoint } from "@/types/database";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  Legend
);

type CashflowSeriesKey = "income" | "saving" | "expense";

interface SeriesMeta {
  key: CashflowSeriesKey;
  label: string;
  barLight: string;
  barDark: string;
  comboBarLight: string;
  comboBarDark: string;
  comboLineLight: string;
  comboLineDark: string;
  swatchClass: string;
  getValue: (s: MonthlySeriesPoint) => number;
}

const SERIES_META: SeriesMeta[] = [
  {
    key: "income",
    label: "Pendapatan",
    barLight: "#7CB518",
    barDark: "#84CC16",
    comboBarLight: "rgba(124, 181, 24, 0.38)",
    comboBarDark: "rgba(132, 204, 22, 0.34)",
    comboLineLight: "#3F6212",
    comboLineDark: "#BEF264",
    swatchClass: "bg-[var(--accent-fill)]",
    getValue: (s) => s.income,
  },
  {
    key: "saving",
    label: "Tabungan",
    barLight: "#EAB308",
    barDark: "#FACC15",
    comboBarLight: "rgba(234, 179, 8, 0.38)",
    comboBarDark: "rgba(250, 204, 21, 0.34)",
    comboLineLight: "#A16207",
    comboLineDark: "#FDE047",
    swatchClass: "bg-[var(--saving-fill)]",
    getValue: (s) => s.saving,
  },
  {
    key: "expense",
    label: "Pengeluaran",
    barLight: "#E07A47",
    barDark: "#F08A55",
    comboBarLight: "rgba(224, 122, 71, 0.38)",
    comboBarDark: "rgba(240, 138, 85, 0.34)",
    comboLineLight: "#9A3412",
    comboLineDark: "#FDBA74",
    swatchClass: "bg-[var(--expense-fill)]",
    getValue: (s) => s.expense,
  },
];

interface CashflowChartProps {
  series: MonthlySeriesPoint[];
}

export function CashflowChart({ series }: CashflowChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  // Default: all 3 checked
  const [selected, setSelected] = React.useState<CashflowSeriesKey[]>([
    "income",
    "saving",
    "expense",
  ]);

  const toggleSeries = (key: CashflowSeriesKey) => {
    setSelected((prev) => {
      if (prev.includes(key)) {
        // Always keep at least 1 series active
        if (prev.length === 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return SERIES_META.map((m) => m.key).filter(
        (k) => k === key || prev.includes(k)
      );
    });
  };

  // Combo chart (Bar + Trend Line + value labels) when 1 or 2 legends are active;
  // default 3 active stays a clean grouped Bar chart.
  const isCombo = selected.length === 1 || selected.length === 2;
  const activeMetaList = React.useMemo(
    () => SERIES_META.filter((m) => selected.includes(m.key)),
    [selected]
  );

  const data = React.useMemo<ChartData<"bar" | "line">>(() => {
    const labels = series.map((s) => s.label);

    if (isCombo && activeMetaList.length > 0) {
      const lineDatasets = activeMetaList.map((m) => ({
        type: "line" as const,
        label: `Tren ${m.label}`,
        data: series.map(m.getValue),
        borderColor: isDark ? m.comboLineDark : m.comboLineLight,
        backgroundColor: isDark ? m.comboLineDark : m.comboLineLight,
        borderWidth: 2.25,
        pointRadius: 3.5,
        pointHoverRadius: 5.5,
        tension: 0.3,
        order: 0,
      }));

      const barDatasets = activeMetaList.map((m) => ({
        type: "bar" as const,
        label: m.label,
        data: series.map(m.getValue),
        backgroundColor: isDark ? m.comboBarDark : m.comboBarLight,
        borderColor: isDark ? m.barDark : m.barLight,
        borderWidth: 1,
        borderRadius: 6,
        maxBarThickness: selected.length === 1 ? 36 : 26,
        order: 1,
      }));

      return {
        labels,
        datasets: [...lineDatasets, ...barDatasets],
      };
    }

    return {
      labels,
      datasets: activeMetaList.map((m) => ({
        type: "bar" as const,
        label: m.label,
        data: series.map(m.getValue),
        backgroundColor: isDark ? m.barDark : m.barLight,
        borderRadius: 6,
        maxBarThickness: 24,
      })),
    };
  }, [series, isDark, isCombo, activeMetaList, selected.length]);

  const valueLabelsPlugin = React.useMemo<Plugin<"bar" | "line">>(
    () => ({
      id: "cashflowComboLabels",
      afterDatasetsDraw(chart) {
        if (!isCombo || activeMetaList.length === 0) return;

        const ctx = chart.ctx;
        ctx.save();
        ctx.font = "600 10px var(--font-dm-sans), system-ui, sans-serif";
        ctx.textAlign = "center";

        if (activeMetaList.length === 1) {
          const meta = chart.getDatasetMeta(0);
          const rawData = chart.data.datasets[0]?.data ?? [];
          if (meta?.data?.length) {
            ctx.fillStyle = isDark ? "#F2F5F0" : "#1F1B16";
            ctx.textBaseline = "bottom";
            meta.data.forEach((pt, idx) => {
              const val = Number(rawData[idx] ?? 0);
              if (val <= 0) return;
              ctx.fillText(formatIDR(val, true), pt.x, pt.y - 8);
            });
          }
        } else if (activeMetaList.length === 2) {
          const meta0 = chart.getDatasetMeta(0);
          const meta1 = chart.getDatasetMeta(1);
          const raw0 = chart.data.datasets[0]?.data ?? [];
          const raw1 = chart.data.datasets[1]?.data ?? [];
          const color0 = isDark
            ? activeMetaList[0].comboLineDark
            : activeMetaList[0].comboLineLight;
          const color1 = isDark
            ? activeMetaList[1].comboLineDark
            : activeMetaList[1].comboLineLight;
          const len = Math.min(meta0?.data?.length ?? 0, meta1?.data?.length ?? 0);

          for (let idx = 0; idx < len; idx += 1) {
            const pt0 = meta0.data[idx];
            const pt1 = meta1.data[idx];
            const val0 = Number(raw0[idx] ?? 0);
            const val1 = Number(raw1[idx] ?? 0);

            if (val0 > 0 && val1 > 0 && Math.abs(pt0.y - pt1.y) < 16) {
              // Avoid overlap when both points are close vertically:
              // put visually higher value above and lower value slightly below
              const zeroHigher = pt0.y <= pt1.y;
              const topY = Math.max(
                chart.chartArea.top + 10,
                Math.min(pt0.y, pt1.y) - 9
              );
              const lowerTopY = Math.min(
                chart.chartArea.bottom - 12,
                Math.max(pt0.y, pt1.y) + 7
              );

              ctx.fillStyle = color0;
              ctx.textBaseline = zeroHigher ? "bottom" : "top";
              ctx.fillText(
                formatIDR(val0, true),
                pt0.x,
                zeroHigher ? topY : lowerTopY
              );

              ctx.fillStyle = color1;
              ctx.textBaseline = zeroHigher ? "top" : "bottom";
              ctx.fillText(
                formatIDR(val1, true),
                pt1.x,
                zeroHigher ? lowerTopY : topY
              );
            } else {
              ctx.textBaseline = "bottom";
              if (val0 > 0) {
                ctx.fillStyle = color0;
                ctx.fillText(
                  formatIDR(val0, true),
                  pt0.x,
                  Math.max(chart.chartArea.top + 10, pt0.y - 8)
                );
              }
              if (val1 > 0) {
                ctx.fillStyle = color1;
                ctx.fillText(
                  formatIDR(val1, true),
                  pt1.x,
                  Math.max(chart.chartArea.top + 10, pt1.y - 8)
                );
              }
            }
          }
        }

        ctx.restore();
      },
    }),
    [isCombo, activeMetaList, isDark]
  );

  const options = React.useMemo<ChartOptions<"bar" | "line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: {
          top: isCombo ? 24 : 4,
          right: isCombo ? 12 : 0,
        },
      },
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
          filter(item) {
            // In combo mode (1 or 2 active), show only the bar datasets in tooltip (avoid duplicate line+bar)
            if (isCombo) return item.datasetIndex >= activeMetaList.length;
            return true;
          },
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
    [isDark, isCombo, activeMetaList.length]
  );

  const chartKey = `${selected.join("-")}-${isDark ? "dark" : "light"}`;

  return (
    <div className="space-y-3">
      {/* Interactive Checkable Legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {SERIES_META.map((m) => {
          const checked = selected.includes(m.key);
          const isOnlyChecked = checked && selected.length === 1;
          return (
            <button
              key={m.key}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => toggleSeries(m.key)}
              title={
                isOnlyChecked
                  ? "Minimal 1 grafik harus aktif"
                  : checked
                    ? `Sembunyikan ${m.label}`
                    : `Tampilkan ${m.label}`
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all select-none",
                checked
                  ? "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                  : "border-transparent bg-[var(--bg-subtle)]/60 text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition-colors",
                  checked
                    ? cn(m.swatchClass, "border-transparent text-white")
                    : "border-[var(--text-muted)]/50 bg-transparent"
                )}
              >
                {checked ? (
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                ) : null}
              </span>
              <span className={cn(!checked && "line-through opacity-75")}>
                {m.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="h-[240px] w-full">
        <Chart
          key={chartKey}
          type="bar"
          data={data}
          options={options}
          plugins={[valueLabelsPlugin]}
        />
      </div>
    </div>
  );
}
