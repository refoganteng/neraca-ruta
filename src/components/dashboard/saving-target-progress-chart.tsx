"use client";

import * as React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarController,
  BarElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { estimateMonthsRemaining, formatIDR } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
import type { AccountWithBalance, GoalWithBalance } from "@/types/database";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarController,
  BarElement,
  Tooltip
);

export type SavingProgressViewMode = "goal" | "account";

export interface GoalAccountSlice {
  goal_id: string;
  goal_name: string;
  account_id: string;
  account_name: string;
  amount: number;
}

const GOAL_PALETTE = [
  "#0EA5E9", // Sky blue
  "#8B5CF6", // Violet
  "#10B981", // Emerald
  "#F59E0B", // Amber
  "#EC4899", // Pink
  "#6366F1", // Indigo
  "#14B8A6", // Teal
  "#F97316", // Orange
];

interface RowMeta {
  id: string;
  name: string;
  current: number;
  target: number;
  pct: number;
  subtitle?: string;
}

interface SegmentSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
  targetShares?: number[];
}

interface SavingTargetProgressChartProps {
  mode: SavingProgressViewMode;
  goals: GoalWithBalance[];
  savingAccounts: AccountWithBalance[];
  goalMatrix: GoalAccountSlice[];
  accountColorMap: Map<string, string>;
}

export function SavingTargetProgressChart({
  mode,
  goals,
  savingAccounts,
  goalMatrix,
  accountColorMap,
}: SavingTargetProgressChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const { rows, segments, remainingValues } = React.useMemo(() => {
    if (mode === "goal") {
      const sortedGoals = [...goals].sort((a, b) => {
        const aPct = a.target_amount > 0 ? a.current_amount / a.target_amount : -1;
        const bPct = b.target_amount > 0 ? b.current_amount / b.target_amount : -1;
        if (b.current_amount !== a.current_amount) {
          return b.current_amount - a.current_amount;
        }
        return bPct - aPct;
      });

      const rowMetas: RowMeta[] = sortedGoals.map((g) => {
        const current = Math.max(0, Number(g.current_amount || 0));
        const target = Math.max(0, Number(g.target_amount || 0));
        const pct = target > 0 ? Math.round((current / target) * 100) : 0;
        const subtitle =
          target > 0
            ? estimateMonthsRemaining(current, target, g.monthly_target)
            : undefined;
        return {
          id: g.id,
          name: g.name,
          current,
          target,
          pct,
          subtitle,
        };
      });

      // Unique saving accounts referenced in matrix or active saving accounts
      const accEntries = new Map<string, string>();
      for (const a of savingAccounts) {
        if (a.balance > 0) accEntries.set(a.id, a.name);
      }
      for (const m of goalMatrix) {
        if (m.amount > 0) accEntries.set(m.account_id, m.account_name);
      }

      const sortedAccs = Array.from(accEntries.entries()).sort((a, b) =>
        a[1].localeCompare(b[1])
      );

      const segList: SegmentSeries[] = sortedAccs.map(([accId, accName], idx) => {
        const color =
          accountColorMap.get(accId) ??
          GOAL_PALETTE[idx % GOAL_PALETTE.length];
        const values = sortedGoals.map((g) => {
          const found = goalMatrix.find(
            (m) => m.goal_id === g.id && m.account_id === accId && m.amount > 0
          );
          return found ? found.amount : 0;
        });
        return { id: accId, label: accName, color, values };
      });

      // Handle any unmapped positive goal balance (if current_amount > sum of matrix slices)
      const unmappedValues = sortedGoals.map((g, rIdx) => {
        const mappedSum = segList.reduce((s, seg) => s + seg.values[rIdx], 0);
        return Math.max(0, Math.round(Number(g.current_amount || 0) - mappedSum));
      });
      if (unmappedValues.some((v) => v > 0)) {
        segList.push({
          id: "__unmapped_acc__",
          label: "Wadah Lainnya",
          color: "#94A3B8",
          values: unmappedValues,
        });
      }

      const rem = rowMetas.map((r, rIdx) => {
        const barSum = segList.reduce((s, seg) => s + seg.values[rIdx], 0);
        return r.target > barSum ? r.target - barSum : 0;
      });

      return { rows: rowMetas, segments: segList, remainingValues: rem };
    }

    // MODE === "account" (Progres Target per Wadah Tabungan)
    // Precompute total positive allocated balance per goal so we can split each goal's target proportionally across the wadah storing it
    const goalPositiveTotals = new Map<string, number>();
    for (const m of goalMatrix) {
      if (m.amount > 0) {
        goalPositiveTotals.set(
          m.goal_id,
          (goalPositiveTotals.get(m.goal_id) ?? 0) + m.amount
        );
      }
    }
    const goalById = new Map(goals.map((g) => [g.id, g]));

    // Ensure any account appearing in goalMatrix is also represented
    const accountMap = new Map<string, { id: string; name: string; balance: number }>();
    for (const a of savingAccounts) {
      accountMap.set(a.id, {
        id: a.id,
        name: a.name,
        balance: Math.max(0, Number(a.balance || 0)),
      });
    }
    for (const m of goalMatrix) {
      if (m.amount > 0 && !accountMap.has(m.account_id)) {
        accountMap.set(m.account_id, {
          id: m.account_id,
          name: m.account_name,
          balance: 0,
        });
      }
    }

    const sortedAccounts = Array.from(accountMap.values()).sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.name.localeCompare(b.name);
    });

    // Build segment series per goal
    const activeGoalsInMatrix = goals.filter((g) =>
      goalMatrix.some((m) => m.goal_id === g.id && m.amount > 0)
    );

    const segList: SegmentSeries[] = activeGoalsInMatrix.map((g, idx) => {
      const color = GOAL_PALETTE[idx % GOAL_PALETTE.length];
      const goalAllocTotal = goalPositiveTotals.get(g.id) ?? 0;

      const values: number[] = [];
      const targetShares: number[] = [];

      for (const acc of sortedAccounts) {
        const slice = goalMatrix.find(
          (m) => m.goal_id === g.id && m.account_id === acc.id && m.amount > 0
        );
        const amt = slice ? slice.amount : 0;
        values.push(amt);

        if (amt > 0 && goalAllocTotal > 0 && g.target_amount > 0) {
          targetShares.push(
            Math.round(g.target_amount * (amt / goalAllocTotal))
          );
        } else {
          targetShares.push(0);
        }
      }

      return {
        id: g.id,
        label: g.name,
        color,
        values,
        targetShares,
      };
    });

    // Also handle any goal in goalMatrix not in active `goals` (e.g. archived goal still holding balance)
    const knownGoalIds = new Set(activeGoalsInMatrix.map((g) => g.id));
    const extraGoals = new Map<string, string>();
    for (const m of goalMatrix) {
      if (m.amount > 0 && !knownGoalIds.has(m.goal_id)) {
        extraGoals.set(m.goal_id, m.goal_name);
      }
    }
    Array.from(extraGoals.entries()).forEach(([gId, gName], extraIdx) => {
      const color =
        GOAL_PALETTE[(activeGoalsInMatrix.length + extraIdx) % GOAL_PALETTE.length];
      const gObj = goalById.get(gId);
      const goalAllocTotal = goalPositiveTotals.get(gId) ?? 0;
      const values = sortedAccounts.map((acc) => {
        const slice = goalMatrix.find(
          (m) => m.goal_id === gId && m.account_id === acc.id && m.amount > 0
        );
        return slice ? slice.amount : 0;
      });
      const targetShares = sortedAccounts.map((_, accIdx) => {
        const amt = values[accIdx];
        if (amt > 0 && goalAllocTotal > 0 && gObj && gObj.target_amount > 0) {
          return Math.round(gObj.target_amount * (amt / goalAllocTotal));
        }
        return 0;
      });
      segList.push({ id: gId, label: gName, color, values, targetShares });
    });

    // Unallocated balance inside saving accounts (if account.balance > sum of goal slices)
    const unallocatedValues = sortedAccounts.map((acc, accIdx) => {
      const allocatedSum = segList.reduce((s, seg) => s + seg.values[accIdx], 0);
      return Math.max(0, Math.round(acc.balance - allocatedSum));
    });
    if (unallocatedValues.some((v) => v > 0)) {
      segList.push({
        id: "__unallocated_goal__",
        label: "Belum Dialokasikan",
        color: "#94A3B8",
        values: unallocatedValues,
        targetShares: sortedAccounts.map(() => 0),
      });
    }

    const rowMetas: RowMeta[] = sortedAccounts.map((acc, accIdx) => {
      const sliceSum = segList.reduce((s, seg) => s + seg.values[accIdx], 0);
      const current = Math.max(acc.balance, sliceSum);
      const target = segList.reduce(
        (s, seg) => s + (seg.targetShares?.[accIdx] ?? 0),
        0
      );
      const pct = target > 0 ? Math.round((current / target) * 100) : 0;
      const activeAllocCount = segList.filter(
        (seg) => seg.id !== "__unallocated_goal__" && seg.values[accIdx] > 0
      ).length;
      return {
        id: acc.id,
        name: acc.name,
        current,
        target,
        pct,
        subtitle:
          activeAllocCount > 0
            ? `${activeAllocCount} alokasi tabungan`
            : "Belum ada alokasi",
      };
    });

    const rem = rowMetas.map((r, rIdx) => {
      const barSum = segList.reduce((s, seg) => s + seg.values[rIdx], 0);
      return r.target > barSum ? r.target - barSum : 0;
    });

    return { rows: rowMetas, segments: segList, remainingValues: rem };
  }, [mode, goals, savingAccounts, goalMatrix, accountColorMap]);

  const visibleSegments = React.useMemo(
    () => segments.filter((seg) => seg.values.some((v) => v > 0)),
    [segments]
  );

  const hasAnyRemainingTarget = React.useMemo(
    () => remainingValues.some((v) => v > 0),
    [remainingValues]
  );

  const chartData = React.useMemo<ChartData<"bar">>(() => {
    const datasets: ChartData<"bar">["datasets"] = visibleSegments.map((seg) => ({
      label: seg.label,
      data: seg.values,
      backgroundColor: seg.color,
      borderColor: isDark ? "#161B16" : "#FDFBF6",
      borderWidth: 1,
      borderRadius: 6,
      borderSkipped: false,
      barThickness: 22,
      stack: "progress",
    }));

    datasets.push({
      label: "Sisa Target",
      data: remainingValues,
      backgroundColor: isDark
        ? "rgba(148, 163, 184, 0.16)"
        : "rgba(100, 116, 139, 0.13)",
      borderColor: isDark
        ? "rgba(148, 163, 184, 0.34)"
        : "rgba(100, 116, 139, 0.28)",
      borderWidth: 1,
      borderRadius: 6,
      borderSkipped: false,
      barThickness: 22,
      stack: "progress",
    });

    return {
      labels: rows.map((r) => r.name),
      datasets,
    };
  }, [rows, visibleSegments, remainingValues, isDark]);

  const endLabelPlugin = React.useMemo<Plugin<"bar">>(
    () => ({
      id: "savingTargetEndLabels",
      afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        const xScale = chart.scales.x;
        const yScale = chart.scales.y;
        if (!xScale || !yScale) return;

        const isCompact = chart.width < 520;
        ctx.save();

        rows.forEach((row, idx) => {
          const yPos = yScale.getPixelForValue(idx);
          const totalBarValue = Math.max(row.current, row.target);
          const xEnd = xScale.getPixelForValue(totalBarValue);

          const curText = formatIDR(row.current, true);
          const tgtText = row.target > 0 ? formatIDR(row.target, true) : null;

          const primaryText = tgtText
            ? isCompact
              ? `${curText} / ${tgtText}`
              : `${curText} / ${tgtText}`
            : curText;
          const badgeText =
            row.target > 0
              ? `${row.pct}%`
              : isCompact
                ? "Non-target"
                : "Tanpa target";

          const isAchieved = row.target > 0 && row.current >= row.target;

          ctx.textAlign = "left";
          ctx.textBaseline = "middle";

          const primaryFont = isCompact
            ? "600 10.5px var(--font-dm-sans), system-ui, sans-serif"
            : "600 11.5px var(--font-dm-sans), system-ui, sans-serif";
          const badgeFont = isCompact
            ? "700 10.5px var(--font-dm-sans), system-ui, sans-serif"
            : "700 11px var(--font-dm-sans), system-ui, sans-serif";
          const subtitleFont = "500 10px var(--font-dm-sans), system-ui, sans-serif";

          ctx.font = primaryFont;
          const primaryWidth = ctx.measureText(primaryText).width;
          ctx.font = badgeFont;
          const badgeFullText = `(${badgeText})`;
          const badgeWidth = ctx.measureText(badgeFullText).width;
          let totalLabelWidth = primaryWidth + 5 + badgeWidth;
          if (row.subtitle && !isCompact) {
            ctx.font = subtitleFont;
            totalLabelWidth = Math.max(
              totalLabelWidth,
              ctx.measureText(row.subtitle).width
            );
          }

          const startX = Math.max(
            xScale.left + 4,
            Math.min(xEnd + 8, chart.width - totalLabelWidth - 4)
          );
          const mainY = yPos - (row.subtitle && !isCompact ? 6 : 0);

          ctx.font = primaryFont;
          ctx.fillStyle = isDark ? "#E5ECE2" : "#1F241F";
          ctx.fillText(primaryText, startX, mainY);

          ctx.font = badgeFont;
          ctx.fillStyle = isAchieved
            ? isDark
              ? "#A3E635"
              : "#3F6212"
            : row.target > 0
              ? isDark
                ? "#FACC15"
                : "#B45309"
              : isDark
                ? "#8E9A8C"
                : "#636A63";
          ctx.fillText(badgeFullText, startX + primaryWidth + 5, mainY);

          if (row.subtitle && !isCompact) {
            ctx.font = subtitleFont;
            ctx.fillStyle = isDark ? "#8E9A8C" : "#6B726B";
            ctx.fillText(row.subtitle, startX, yPos + 8);
          }
        });

        ctx.restore();
      },
    }),
    [rows, isDark]
  );

  const options = React.useMemo<ChartOptions<"bar">>(
    () => ({
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: (ctx) => {
          const w = ctx.chart?.width ?? 640;
          return {
            top: 4,
            bottom: 4,
            left: 2,
            right: w < 520 ? 140 : 196,
          };
        },
      },
      interaction: {
        mode: "index",
        axis: "y",
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? "#1E241E" : "#FFFFFF",
          titleColor: isDark ? "#F2F5F0" : "#161916",
          bodyColor: isDark ? "#D2DCD0" : "#374037",
          footerColor: isDark ? "#A3E635" : "#3F6212",
          borderColor: isDark ? "#2B332B" : "#E4E7E0",
          borderWidth: 1,
          padding: 12,
          cornerRadius: 12,
          filter(item) {
            return Number(item.raw ?? 0) > 0;
          },
          callbacks: {
            title(items) {
              const idx = items[0]?.dataIndex ?? 0;
              const row = rows[idx];
              if (!row) return "";
              return row.target > 0
                ? `${row.name} (${row.pct}% tercapai)`
                : row.name;
            },
            label(ctx) {
              const val = Number(ctx.raw ?? 0);
              const dsLabel = ctx.dataset.label ?? "";
              if (dsLabel === "Sisa Target") {
                return ` Sisa Target: ${formatIDR(val)}`;
              }
              if (mode === "account") {
                const seg = visibleSegments[ctx.datasetIndex];
                const share = seg?.targetShares?.[ctx.dataIndex] ?? 0;
                if (share > 0) {
                  return ` ${dsLabel}: ${formatIDR(val)} (target ${formatIDR(share, true)})`;
                }
              }
              return ` ${dsLabel}: ${formatIDR(val)}`;
            },
            footer(items) {
              const idx = items[0]?.dataIndex ?? 0;
              const row = rows[idx];
              if (!row) return "";
              const lines: string[] = [];
              if (row.target > 0) {
                lines.push(
                  `Saldo ${formatIDR(row.current)} dari target ${formatIDR(row.target)}`
                );
              } else {
                lines.push(`Total Saldo: ${formatIDR(row.current)}`);
              }
              if (row.subtitle) {
                lines.push(row.subtitle);
              }
              return lines;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          beginAtZero: true,
          border: { display: false },
          grid: {
            color: isDark ? "#232A23" : "#EFF1EC",
          },
          ticks: {
            color: isDark ? "#8E9A8C" : "#636A63",
            font: { size: 11 },
            maxTicksLimit: 6,
            callback(value) {
              return formatIDR(Number(value), true);
            },
          },
        },
        y: {
          stacked: true,
          border: { display: false },
          grid: { display: false },
          ticks: {
            color: isDark ? "#E5ECE2" : "#1F241F",
            font: { size: 11.5, weight: 600 },
            callback(_, index) {
              const name = rows[index]?.name ?? "";
              return name.length > 20 ? `${name.slice(0, 19)}…` : name;
            },
          },
        },
      },
    }),
    [rows, visibleSegments, mode, isDark]
  );

  if (rows.length === 0) {
    return (
      <p className="text-xs text-[var(--text-muted)] text-center py-6">
        {mode === "goal"
          ? "Belum ada alokasi tabungan."
          : "Belum ada wadah tabungan."}
      </p>
    );
  }

  const chartHeight = Math.max(190, rows.length * 52 + 42);

  return (
    <div className="space-y-3.5">
      {/* Dynamic Legend */}
      {visibleSegments.length > 0 || hasAnyRemainingTarget ? (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-[var(--text-secondary)]">
          {visibleSegments.map((seg) => (
            <span key={seg.id} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span className="privacy-blur">{seg.label}</span>
            </span>
          ))}
          {hasAnyRemainingTarget ? (
            <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
              <span className="h-2.5 w-2.5 rounded-xs shrink-0 border border-[var(--text-muted)]/45 bg-[var(--bg-subtle)]" />
              <span>Sisa Target</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div style={{ height: `${chartHeight}px` }} className="w-full">
        <Bar
          key={`${mode}-${theme}-${rows.length}`}
          data={chartData}
          options={options}
          plugins={[endLabelPlugin]}
        />
      </div>
    </div>
  );
}
