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
    comboBarLight: "rgba(124, 181, 24, 0.42)",
    comboBarDark: "rgba(132, 204, 22, 0.36)",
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
    comboBarLight: "rgba(234, 179, 8, 0.42)",
    comboBarDark: "rgba(250, 204, 21, 0.36)",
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
    comboBarLight: "rgba(224, 122, 71, 0.42)",
    comboBarDark: "rgba(240, 138, 85, 0.36)",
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

  const isSingleCombo = selected.length === 1;
  const activeMetaList = React.useMemo(
    () => SERIES_META.filter((m) => selected.includes(m.key)),
    [selected]
  );

  const data = React.useMemo<ChartData<"bar" | "line">>(() => {
    const labels = series.map((s) => s.label);

    if (isSingleCombo && activeMetaList[0]) {
      const m = activeMetaList[0];
      const vals = series.map(m.getValue);
      return {
        labels,
        datasets: [
          {
            type: "line" as const,
            label: `Tren ${m.label}`,
            data: vals,
            borderColor: isDark ? m.comboLineDark : m.comboLineLight,
            backgroundColor: isDark ? m.comboLineDark : m.comboLineLight,
            borderWidth: 2.25,
            pointRadius: 3.5,
            pointHoverRadius: 5.5,
            tension: 0.3,
            order: 0,
          },
          {
            type: "bar" as const,
            label: m.label,
            data: vals,
            backgroundColor: isDark ? m.comboBarDark : m.comboBarLight,
            borderColor: isDark ? m.barDark : m.barLight,
            borderWidth: 1,
            borderRadius: 6,
            maxBarThickness: 36,
            order: 1,
          },
        ],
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
        maxBarThickness: selected.length === 2 ? 28 : 24,
      })),
    };
  }, [series, isDark, isSingleCombo, activeMetaList, selected.length]);

  const valueLabelsPlugin = React.useMemo<Plugin<"bar" | "line">>(
    () => ({
      id: "cashflowSingleComboLabels",
      afterDatasetsDraw(chart) {
        if (!isSingleCombo) return;
        const meta = chart.getDatasetMeta(0); // line dataset
        if (!meta?.data?.length) return;
        const rawData = chart.data.datasets[0]?.data ?? [];

        const ctx = chart.ctx;
        ctx.save();
        ctx.font = "600 10.5px var(--font-dm-sans), system-ui, sans-serif";
        ctx.fillStyle = isDark ? "#F2F5F0" : "#1F1B16";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";

        meta.data.forEach((pt, idx) => {
          const val = Number(rawData[idx] ?? 0);
          if (val <= 0) return;
          const text = formatIDR(val, true);
          ctx.fillText(text, pt.x, pt.y - 8);
        });
        ctx.restore();
      },
    }),
    [isSingleCombo, isDark]
  );

  const options = React.useMemo<ChartOptions<"bar" | "line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: {
          top: isSingleCombo ? 24 : 4,
          right: isSingleCombo ? 12 : 0,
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
            // In single-series combo mode, show only the bar entry in tooltip (avoid duplicate line+bar)
            if (isSingleCombo) return item.datasetIndex === 1;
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
    [isDark, isSingleCombo]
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
