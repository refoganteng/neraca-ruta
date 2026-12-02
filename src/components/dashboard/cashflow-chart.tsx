"use client";

import * as React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarController,
  BarElement,
  Tooltip,
  Legend,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Chart } from "react-chartjs-2";
import { cn, formatIDR } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
import { Checkbox } from "@/components/ui/checkbox";
import type { MonthlySeriesPoint } from "@/types/database";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarController,
  BarElement,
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
  checkboxCheckedClass: string;
  getValue: (s: MonthlySeriesPoint) => number;
}

const SERIES_META: SeriesMeta[] = [
  {
    key: "income",
    label: "Pendapatan",
    barLight: "#7CB518",
    barDark: "#84CC16",
    comboBarLight: "rgba(124, 181, 24, 0.36)",
    comboBarDark: "rgba(132, 204, 22, 0.32)",
    comboLineLight: "#3F6212",
    comboLineDark: "#BEF264",
    checkboxCheckedClass:
      "data-[state=checked]:bg-[#7CB518] dark:data-[state=checked]:bg-[#84CC16] data-[state=checked]:border-transparent",
    getValue: (s) => s.income,
  },
  {
    key: "saving",
    label: "Tabungan",
    barLight: "#EAB308",
    barDark: "#FACC15",
    comboBarLight: "rgba(234, 179, 8, 0.36)",
    comboBarDark: "rgba(250, 204, 21, 0.32)",
    comboLineLight: "#A16207",
    comboLineDark: "#FDE047",
    checkboxCheckedClass:
      "data-[state=checked]:bg-[#EAB308] dark:data-[state=checked]:bg-[#FACC15] data-[state=checked]:border-transparent",
    getValue: (s) => s.saving,
  },
  {
    key: "expense",
    label: "Pengeluaran",
    barLight: "#E07A47",
    barDark: "#F08A55",
    comboBarLight: "rgba(224, 122, 71, 0.36)",
    comboBarDark: "rgba(240, 138, 85, 0.32)",
    comboLineLight: "#9A3412",
    comboLineDark: "#FDBA74",
    checkboxCheckedClass:
      "data-[state=checked]:bg-[#E07A47] dark:data-[state=checked]:bg-[#F08A55] data-[state=checked]:border-transparent",
    getValue: (s) => s.expense,
  },
];

interface PointXY {
  x: number;
  y: number;
}

/**
 * Draw a smooth monotone cubic Hermite spline passing through every bar center (x, y)
 * without overshooting below 0 or above local peaks.
 */
function drawMonotoneCurve(ctx: CanvasRenderingContext2D, pts: PointXY[]) {
  const n = pts.length;
  if (n === 0) return;

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (n === 1) return;
  if (n === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.stroke();
    return;
  }

  const dx: number[] = new Array(n - 1);
  const slopes: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = pts[i + 1].x - pts[i].x;
    slopes[i] = dx[i] !== 0 ? (pts[i + 1].y - pts[i].y) / dx[i] : 0;
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i += 1) {
    const m0 = slopes[i - 1];
    const m1 = slopes[i];
    if (m0 * m1 <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (2 * m0 * m1) / (m0 + m1);
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    const segDx = dx[i];
    const cp1x = pts[i].x + segDx / 3;
    const cp1y = pts[i].y + (tangents[i] * segDx) / 3;
    const cp2x = pts[i + 1].x - segDx / 3;
    const cp2y = pts[i + 1].y - (tangents[i + 1] * segDx) / 3;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, pts[i + 1].x, pts[i + 1].y);
  }
  ctx.stroke();
}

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

  // Combo chart (Bar + bar-aligned Trend Line + value labels) when 1 or 2 legends are active;
  // default 3 active stays a clean grouped Bar chart.
  const isCombo = selected.length === 1 || selected.length === 2;
  const activeMetaList = React.useMemo(
    () => SERIES_META.filter((m) => selected.includes(m.key)),
    [selected]
  );

  const data = React.useMemo<ChartData<"bar">>(() => {
    const labels = series.map((s) => s.label);

    return {
      labels,
      datasets: activeMetaList.map((m) => ({
        type: "bar" as const,
        label: m.label,
        data: series.map(m.getValue),
        backgroundColor: isCombo
          ? isDark
            ? m.comboBarDark
            : m.comboBarLight
          : isDark
            ? m.barDark
            : m.barLight,
        borderColor: isCombo
          ? isDark
            ? m.barDark
            : m.barLight
          : undefined,
        borderWidth: isCombo ? 1 : 0,
        borderRadius: 6,
        maxBarThickness:
          selected.length === 1 ? 38 : selected.length === 2 ? 28 : 24,
      })),
    };
  }, [series, isDark, isCombo, activeMetaList, selected.length]);

  const barAlignedComboPlugin = React.useMemo<Plugin<"bar">>(
    () => ({
      id: "cashflowBarAlignedCombo",
      afterDatasetsDraw(chart) {
        if (!isCombo || activeMetaList.length === 0) return;

        const ctx = chart.ctx;
        const ringColor = isDark ? "#181C18" : "#FFFDF9";

        const seriesPoints: {
          meta: SeriesMeta;
          color: string;
          pts: { x: number; y: number; val: number }[];
        }[] = [];

        activeMetaList.forEach((seriesMeta, dsIdx) => {
          const dsMeta = chart.getDatasetMeta(dsIdx);
          const rawData = chart.data.datasets[dsIdx]?.data ?? [];
          if (!dsMeta?.data?.length) return;

          const color = isDark
            ? seriesMeta.comboLineDark
            : seriesMeta.comboLineLight;

          const pts = dsMeta.data.map((el, idx) => ({
            x: el.x,
            y: el.y,
            val: Number(rawData[idx] ?? 0),
          }));
          seriesPoints.push({ meta: seriesMeta, color, pts });
        });

        ctx.save();

        // 1. Draw smooth trend lines aligned exactly to each bar's center (bar.x, bar.y)
        for (const sp of seriesPoints) {
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 2.25;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          drawMonotoneCurve(ctx, sp.pts);
        }

        // 2. Draw crisp dots dead-center on top of every bar
        for (const sp of seriesPoints) {
          for (const pt of sp.pts) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = sp.color;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = ringColor;
            ctx.stroke();
          }
        }

        // 3. Draw value labels aligned to each bar center (with collision avoidance for narrow widths)
        ctx.font = "600 10.5px var(--font-dm-sans), system-ui, sans-serif";
        ctx.textAlign = "center";

        if (seriesPoints.length === 1) {
          const sp = seriesPoints[0];
          ctx.fillStyle = sp.color;
          ctx.textBaseline = "bottom";
          for (const pt of sp.pts) {
            if (pt.val <= 0) continue;
            ctx.fillText(
              formatIDR(pt.val, true),
              pt.x,
              Math.max(13, pt.y - 9)
            );
          }
        } else if (seriesPoints.length === 2) {
          const sp0 = seriesPoints[0];
          const sp1 = seriesPoints[1];
          const len = Math.min(sp0.pts.length, sp1.pts.length);

          for (let idx = 0; idx < len; idx += 1) {
            const p0 = sp0.pts[idx];
            const p1 = sp1.pts[idx];
            const horizontallyClose = Math.abs(p1.x - p0.x) < 54;
            const verticallyClose = Math.abs(p0.y - p1.y) < 16;

            if (p0.val > 0 && p1.val > 0 && horizontallyClose && verticallyClose) {
              const zeroHigher = p0.y <= p1.y;
              const upperY = Math.max(13, Math.min(p0.y, p1.y) - 10);
              const lowerTopY = Math.min(
                chart.chartArea.bottom - 12,
                Math.max(p0.y, p1.y) + 8
              );

              ctx.fillStyle = sp0.color;
              ctx.textBaseline = zeroHigher ? "bottom" : "top";
              ctx.fillText(
                formatIDR(p0.val, true),
                p0.x,
                zeroHigher ? upperY : lowerTopY
              );

              ctx.fillStyle = sp1.color;
              ctx.textBaseline = zeroHigher ? "top" : "bottom";
              ctx.fillText(
                formatIDR(p1.val, true),
                p1.x,
                zeroHigher ? lowerTopY : upperY
              );
            } else {
              ctx.textBaseline = "bottom";
              if (p0.val > 0) {
                ctx.fillStyle = sp0.color;
                ctx.fillText(
                  formatIDR(p0.val, true),
                  p0.x,
                  Math.max(13, p0.y - 9)
                );
              }
              if (p1.val > 0) {
                ctx.fillStyle = sp1.color;
                ctx.fillText(
                  formatIDR(p1.val, true),
                  p1.x,
                  Math.max(13, p1.y - 9)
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

  const options = React.useMemo<ChartOptions<"bar">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: {
          top: isCombo ? 24 : 4,
          right: isCombo ? 14 : 0,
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
          grace: isCombo ? "12%" : 0,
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
    [isDark, isCombo]
  );

  const chartKey = `${selected.join("-")}-${isDark ? "dark" : "light"}`;

  return (
    <div className="space-y-3">
      {/* Interactive Checkable Legend (shadcn Checkbox) */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {SERIES_META.map((m) => {
          const checked = selected.includes(m.key);
          const isOnlyChecked = checked && selected.length === 1;
          const checkboxId = `cashflow-legend-${m.key}`;
          return (
            <label
              key={m.key}
              htmlFor={checkboxId}
              title={
                isOnlyChecked
                  ? "Minimal 1 grafik harus aktif"
                  : checked
                    ? `Sembunyikan ${m.label}`
                    : `Tampilkan ${m.label}`
              }
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all select-none",
                checked
                  ? "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                  : "border-transparent bg-[var(--bg-subtle)]/60 text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              )}
            >
              <Checkbox
                id={checkboxId}
                checked={checked}
                onCheckedChange={() => toggleSeries(m.key)}
                className={cn("h-3.5 w-3.5", m.checkboxCheckedClass)}
              />
              <span className={cn(!checked && "line-through opacity-75")}>
                {m.label}
              </span>
            </label>
          );
        })}
      </div>

      <div className="h-[240px] w-full">
        <Chart
          key={chartKey}
          type="bar"
          data={data}
          options={options}
          plugins={[barAlignedComboPlugin]}
        />
      </div>
    </div>
  );
}
