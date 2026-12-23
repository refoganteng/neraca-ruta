"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  MdAccountBalanceWallet,
  MdAdd,
  MdAutoAwesome,
  MdChevronRight,
  MdClose,
  MdDarkMode,
  MdDashboard,
  MdEdit,
  MdEventRepeat,
  MdFileDownload,
  MdGroup,
  MdInfoOutline,
  MdLastPage,
  MdLightMode,
  MdLogout,
  MdMenu,
  MdMenuOpen,
  MdNotifications,
  MdNotificationsActive,
  MdSavings,
  MdSettings,
  MdSwapHoriz,
  MdTune,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { cn, FAMILY_ROLE_LABELS, formatIDR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";
import { CreatorFooter } from "@/components/layout/creator-footer";
import { InstallPwaButton } from "@/components/pwa/install-pwa-button";
import { PullToRefresh } from "@/components/pwa/pull-to-refresh";
import { ReminderPopup } from "@/components/reminders/reminder-popup";
import {
  ReminderProvider,
  useReminders,
} from "@/components/reminders/reminder-provider";
import { ScheduledTopbarMenu } from "@/components/scheduled/scheduled-topbar-menu";
import { PrivacyToggleButton } from "@/components/layout/privacy-toggle-button";
import { BudgetBatteryIndicator } from "@/components/layout/budget-battery-indicator";
import { CryptoProvider } from "@/components/crypto/crypto-provider";
import {
  E2eeLedgerProvider,
  useE2eeLedger,
} from "@/components/crypto/e2ee-ledger-provider";
import { FamilyKeyPromptModal } from "@/components/crypto/family-key-prompt-modal";
import { QuickAddModal } from "@/components/transactions/quick-add-modal";
import { HouseholdLiveSync } from "@/components/layout/household-live-sync";
import { Modal } from "@/components/ui/modal";
import type {
  AccountWithBalance,
  CategoryItem,
  ExecutedScheduleNotice,
  GoalWithBalance,
  Household,
  HouseholdMember,
  ReminderItem,
  ScheduledTransactionItem,
} from "@/types/database";

interface AppShellProps {
  household: Household;
  currentMember: HouseholdMember | null;
  members: HouseholdMember[];
  userEmail: string;
  userAvatar: string | null;
  initialReminders: ReminderItem[];
  remindersTableReady: boolean;
  allAccounts: AccountWithBalance[];
  freespaceAccounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  categories: CategoryItem[];
  initialSchedules: ScheduledTransactionItem[];
  justExecutedSchedules: ExecutedScheduleNotice[];
  isSuperAdmin?: boolean;
  e2eeExempt?: boolean;
  pendingAccessCount?: number;
  monthExpense?: number;
  monthlyBudget?: number;
  monthLabel?: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: MdDashboard },
  { href: "/transaksi", label: "Transaksi", icon: MdSwapHoriz },
  { href: "/terjadwal", label: "Terjadwal", icon: MdEventRepeat },
  { href: "/wadah", label: "Wadah & Saldo", icon: MdAccountBalanceWallet },
  { href: "/tabungan", label: "Tabungan", icon: MdSavings },
  { href: "/budget", label: "Budget", icon: MdTune },
  { href: "/laporan", label: "Laporan", icon: MdFileDownload },
  { href: "/pengaturan", label: "Pengaturan", icon: MdSettings },
];

export function AppShell(props: AppShellProps) {
  return (
    <CryptoProvider
      householdId={props.household.id}
      isSuperAdmin={Boolean(props.e2eeExempt ?? props.isSuperAdmin)}
    >
      <E2eeLedgerProvider
        householdId={props.household.id}
        members={props.members}
      >
        <ReminderProvider
          householdId={props.household.id}
          initialReminders={props.initialReminders}
          tableReady={props.remindersTableReady}
        >
          <AppShellInner {...props} />
        </ReminderProvider>
      </E2eeLedgerProvider>
    </CryptoProvider>
  );
}

function AppShellInner({
  household,
  currentMember,
  members,
  userEmail,
  userAvatar,
  allAccounts,
  freespaceAccounts,
  goals,
  categories,
  initialSchedules,
  justExecutedSchedules,
  isSuperAdmin = false,
  pendingAccessCount = 0,
  monthExpense = 0,
  monthlyBudget = 0,
  monthLabel = "",
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [mobileCatatChoiceOpen, setMobileCatatChoiceOpen] = React.useState(false);
  const [mobileQuickOpen, setMobileQuickOpen] = React.useState(false);
  const { hydrated: remindersReady, dueToday, openPopup } = useReminders();
  const ledger = useE2eeLedger();
  const useClientLedger = Boolean(ledger?.enabled && ledger.ready);
  const liveAllAccounts = useClientLedger ? ledger!.accounts : allAccounts;
  const liveFreespaceAccounts = useClientLedger
    ? ledger!.freespaceAccounts
    : freespaceAccounts;
  const liveGoals = useClientLedger ? ledger!.goals : goals;
  const liveCategories = useClientLedger ? ledger!.categories : categories;
  const liveSchedules = useClientLedger ? ledger!.schedules : initialSchedules;
  const liveJustExecuted = useClientLedger
    ? [...justExecutedSchedules, ...ledger!.executedSchedules]
    : justExecutedSchedules;
  const liveMonthExpense = useClientLedger
    ? ledger!.currentMonthExpense
    : monthExpense;
  const liveMonthlyBudget = useClientLedger
    ? ledger!.currentMonthlyBudget
    : monthlyBudget;
  const dueCount = remindersReady ? dueToday.length : 0;

  const sidebarNavItems = React.useMemo(
    () =>
      isSuperAdmin
        ? [
            ...NAV_ITEMS,
            { href: "/manajemen-user", label: "Manajemen User", icon: MdGroup },
          ]
        : NAV_ITEMS,
    [isSuperAdmin]
  );

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const totalFreespace = React.useMemo(
    () =>
      liveFreespaceAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0),
    [liveFreespaceAccounts]
  );

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const initials = (currentMember?.display_name || userEmail || "NR")
    .slice(0, 2)
    .toUpperCase();

  const currentPageLabel = React.useMemo(() => {
    if (pathname === "/") return "Dashboard";
    if (pathname.startsWith("/cepat")) return "Catat Cepat";
    if (pathname.startsWith("/transaksi/bulk")) return "Catat Massal AI";
    if (pathname.startsWith("/transaksi")) return "Transaksi";
    if (pathname.startsWith("/terjadwal")) return "Transaksi Terjadwal";
    if (pathname.startsWith("/wadah")) return "Wadah & Saldo";
    if (pathname.startsWith("/tabungan")) return "Tabungan & Target";
    if (pathname.startsWith("/budget")) return "Budget & Kategori";
    if (pathname.startsWith("/laporan")) return "Laporan";
    if (pathname.startsWith("/reminder")) return "Reminder";
    if (pathname.startsWith("/pengaturan")) return "Pengaturan";
    if (pathname.startsWith("/manajemen-user")) return "Manajemen User";
    if (pathname.startsWith("/tentang")) return "Tentang NERUTA";
    return "Dashboard";
  }, [pathname]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Navigasi utama"
        className={cn(
          "hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-[var(--border-default)] bg-[var(--bg-surface)] transition-[width] duration-200 shrink-0",
          collapsed ? "w-[74px]" : "w-[236px]"
        )}
      >
        <div
          className={cn(
            "h-20 flex items-center justify-center border-b border-[var(--border-default)]",
            collapsed ? "px-2" : "px-4"
          )}
        >
          <Link
            href="/"
            className="flex items-center justify-center min-w-0 hover:opacity-90 transition-opacity"
          >
            {collapsed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/favicon.webp"
                alt="NERUTA"
                width={42}
                height={42}
                className="h-10 w-10 object-contain shrink-0"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/logo-aplikasi-sidebar.webp"
                alt="NERUTA"
                width={176}
                height={64}
                className="h-13 w-auto object-contain"
              />
            )}
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const showPendingBadge =
              item.href === "/manajemen-user" && pendingAccessCount > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[var(--accent-tint)] text-[var(--accent-text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                  collapsed && "justify-center px-0"
                )}
                title={
                  collapsed
                    ? showPendingBadge
                      ? `${item.label} (${pendingAccessCount} menunggu persetujuan)`
                      : item.label
                    : undefined
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed ? (
                  <span className="flex flex-1 items-center justify-between gap-2 min-w-0">
                    <span className="truncate">{item.label}</span>
                    {showPendingBadge ? (
                      <span
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--danger-solid)] px-1.5 text-[10px] font-bold text-white tabular-nums privacy-keep shrink-0"
                        title={`${pendingAccessCount} permintaan akses baru menunggu konfirmasi`}
                      >
                        {pendingAccessCount > 99 ? "99+" : pendingAccessCount}
                      </span>
                    ) : null}
                  </span>
                ) : showPendingBadge ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[var(--danger-solid)] ring-2 ring-[var(--bg-surface)]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Yellow/Warning Reminder Button + Green Freespace Summary above sidebar separator */}
        <div className={cn("px-3 pb-3 space-y-2.5", collapsed && "px-2")}>
          <div
            className={cn(
              "relative flex items-center rounded-xl border transition-colors",
              pathname.startsWith("/reminder")
                ? "border-[var(--saving-fill)] bg-[var(--saving-tint)] text-[var(--saving-text)] shadow-xs"
                : "border-[var(--saving-fill)]/45 bg-[var(--saving-tint)]/80 text-[var(--saving-text)] hover:border-[var(--saving-fill)] hover:bg-[var(--saving-tint)]",
              collapsed && "justify-center"
            )}
          >
            <Link
              href="/reminder"
              className={cn(
                "flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold",
                collapsed && "justify-center px-0"
              )}
              title={collapsed ? "Reminder" : undefined}
            >
              <MdNotifications className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {!collapsed ? (
                <span className="flex items-center gap-2 truncate">
                  <span className="truncate">Reminder</span>
                  {dueCount > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--saving-fill)] px-1.5 text-[10px] font-bold text-[#1F1B16] tabular-nums privacy-keep">
                      {dueCount}
                    </span>
                  ) : null}
                </span>
              ) : dueCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[var(--saving-fill)]"
                />
              ) : null}
            </Link>

            {!collapsed ? (
              <button
                type="button"
                onClick={openPopup}
                aria-label="Tampilkan popup reminder"
                title="Tampilkan popup reminder"
                className="mr-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--saving-text)] hover:bg-[var(--saving-fill)]/20 transition-colors"
              >
                <MdNotificationsActive className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {!collapsed && liveFreespaceAccounts.length > 0 ? (
            <Link
              href="/wadah"
              className="block rounded-xl border border-[var(--accent-solid)]/30 bg-[var(--accent-tint)] p-3 transition-colors hover:border-[var(--accent-solid)]/55"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                  Freespace
                </span>
                <MdAccountBalanceWallet
                  className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1 font-display text-sm font-bold tabular-nums text-[var(--accent-text)]">
                {formatIDR(totalFreespace)}
              </p>
              <div className="mt-2 pt-2 border-t border-[var(--accent-solid)]/20 space-y-1 max-h-28 overflow-y-auto pr-0.5">
                {liveFreespaceAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-[var(--text-secondary)] truncate privacy-blur">
                      {acc.name}
                    </span>
                    <span className="font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                      {formatIDR(acc.balance)}
                    </span>
                  </div>
                ))}
              </div>
            </Link>
          ) : null}
        </div>

        <div className="p-3 border-t border-[var(--border-default)]">
          <Link
            href="/tentang"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              pathname.startsWith("/tentang")
                ? "bg-[var(--accent-tint)] text-[var(--accent-text)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
              collapsed && "justify-center px-0"
            )}
            title={collapsed ? "Tentang NERUTA" : undefined}
          >
            <MdInfoOutline className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {!collapsed ? <span>Tentang NERUTA</span> : null}
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sticky top-0 z-30 border-b border-[var(--border-default)]/80 bg-[var(--bg-surface)]/88 backdrop-blur-md pt-[env(safe-area-inset-top)]">
          <div className="h-14 lg:h-16 px-3.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2.5">
          {/* Left: Mobile = Burger + NERUTA / Page Title | Desktop = Collapse Sidebar Icon + Nama Ruta > Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              title="Menu"
              className="lg:hidden relative h-9 w-9 shrink-0 rounded-xl active:scale-95 transition-transform"
            >
              <MdMenu className="h-5 w-5" aria-hidden="true" />
              {pendingAccessCount > 0 || dueCount > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--bg-surface)]",
                    pendingAccessCount > 0
                      ? "bg-[var(--danger-solid)]"
                      : "bg-[var(--saving-fill)]"
                  )}
                />
              ) : null}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              title={collapsed ? "Perluas menu" : "Ciutkan menu"}
              className="hidden lg:inline-flex h-9 w-9 shrink-0"
            >
              {collapsed ? (
                <MdLastPage className="h-4 w-4" aria-hidden="true" />
              ) : (
                <MdMenuOpen className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0">
              <Link
                href="/"
                className="flex items-center gap-2 min-w-0 hover:opacity-85 transition-opacity"
              >
                {pathname === "/" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/logo-aplikasi-sidebar.webp"
                    alt="NERUTA"
                    width={105}
                    height={38}
                    className="h-7 w-auto object-contain lg:hidden shrink-0"
                  />
                ) : (
                  <span className="lg:hidden font-display text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                    {currentPageLabel}
                  </span>
                )}
                <span className="hidden lg:inline font-display text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                  {household.name}
                </span>
              </Link>
              <MdChevronRight
                className="hidden lg:block h-4 w-4 text-[var(--text-muted)] shrink-0"
                aria-hidden="true"
              />
              <span className="hidden lg:inline text-sm font-medium text-[var(--text-secondary)] truncate">
                {currentPageLabel}
              </span>
            </nav>
          </div>

          {/* Right: Mobile = Baterai + Mata + Theme + Logo Akun | Desktop = Baterai + Mata + Scheduled + Install + Theme + Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <BudgetBatteryIndicator
              monthExpense={liveMonthExpense}
              monthlyBudget={liveMonthlyBudget}
              monthLabel={monthLabel}
            />
            <PrivacyToggleButton />

            <div className="hidden lg:flex items-center gap-2">
              <ScheduledTopbarMenu
                schedules={liveSchedules}
                justExecuted={liveJustExecuted}
              />
              <InstallPwaButton iconOnly />
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
              }
              title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
              className="h-9 w-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              {theme === "dark" ? (
                <MdLightMode className="h-4 w-4" aria-hidden="true" />
              ) : (
                <MdDarkMode className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            {/* Mobile: Google Avatar links cleanly to Pengaturan */}
            <Link
              href="/pengaturan"
              className="lg:hidden relative inline-flex items-center justify-center rounded-full"
              aria-label="Profil dan Pengaturan"
            >
              {userAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={userAvatar}
                  alt={currentMember?.display_name || "Profil Google"}
                  width={32}
                  height={32}
                  className="h-8 w-8 rounded-full border border-[var(--border-default)] object-cover shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
            </Link>

            {/* Desktop: Name + Role + Google Avatar + Logout */}
            <div className="hidden lg:flex items-center gap-2.5 pl-2 border-l border-[var(--border-default)]">
              <div className="flex flex-col items-end leading-tight">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {currentMember?.display_name || userEmail}
                </span>
                {currentMember ? (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {FAMILY_ROLE_LABELS[currentMember.family_role] ??
                      currentMember.family_role}
                  </span>
                ) : null}
              </div>

              {userAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={userAvatar}
                  alt={currentMember?.display_name || "Profil Google"}
                  width={32}
                  height={32}
                  className="h-8 w-8 rounded-full border border-[var(--border-default)] object-cover shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleSignOut}
                aria-label="Keluar akun"
                title="Keluar"
              >
                <MdLogout className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          </div>
        </header>

        <main
          className={cn(
            "flex-1 px-3.5 py-4 sm:p-4 lg:p-6 w-full mx-auto transition-[max-width] duration-200",
            collapsed ? "max-w-full" : "max-w-[1400px]"
          )}
        >
          {children}
        </main>

        {/* Pinned / Sticky Creator Footer (Desktop only) */}
        <footer className="sticky bottom-0 z-20 hidden lg:block border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-xs px-6 py-2.5">
          <CreatorFooter />
        </footer>
      </div>

      {/* Native-Style Mobile Bottom Navigation with Elevated FAB & Safe-Area Inset */}
      <nav
        aria-label="Navigasi mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-default)]/80 bg-[var(--bg-surface)]/92 backdrop-blur-lg shadow-[0_-4px_20px_rgba(0,0,0,0.05)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-end"
      >
        {NAV_ITEMS.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold transition-all active:scale-95",
                active ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                  active && "bg-[var(--accent-tint)]"
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <div className="flex flex-col items-center justify-end">
          <button
            type="button"
            onClick={() => setMobileCatatChoiceOpen(true)}
            aria-label="Catat transaksi baru"
            className={cn(
              "-mt-5 flex h-13 w-13 items-center justify-center rounded-2xl bg-[var(--accent-solid)] text-white shadow-lg shadow-[var(--accent-solid)]/30 ring-4 ring-[var(--bg-surface)] transition-transform active:scale-95",
              (mobileQuickOpen || mobileCatatChoiceOpen) && "ring-[var(--accent-tint)]"
            )}
          >
            <MdAdd className="h-6 w-6" aria-hidden="true" />
          </button>
          <span
            className={cn(
              "mt-1 text-[10px] font-semibold",
              mobileQuickOpen || mobileCatatChoiceOpen
                ? "text-[var(--accent-text)]"
                : "text-[var(--text-muted)]"
            )}
          >
            Catat
          </span>
        </div>

        {NAV_ITEMS.slice(3, 5).map((item) => {
          const Icon = item.icon;
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold transition-all active:scale-95",
                active ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                  active && "bg-[var(--accent-tint)]"
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="truncate">{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Burger Drawer (Complete Menu) */}
      {mobileMenuOpen ? (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi lengkap"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] animate-[fadeIn_180ms_ease-out]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[292px] max-w-[85vw] flex-col rounded-r-3xl border-r border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] animate-[drawerIn_220ms_cubic-bezier(0.16,1,0.3,1)]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-default)] px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/favicon.webp"
                  alt="NERUTA"
                  width={34}
                  height={34}
                  className="h-8 w-8 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                    {household.name}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {currentMember?.display_name || userEmail}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="h-8 w-8 shrink-0"
              >
                <MdClose className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              <nav aria-label="Menu utama mobile" className="space-y-1">
                {sidebarNavItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  const showPendingBadge =
                    item.href === "/manajemen-user" && pendingAccessCount > 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "bg-[var(--accent-tint)] text-[var(--accent-text)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className="flex flex-1 items-center justify-between gap-2 min-w-0">
                        <span className="truncate">{item.label}</span>
                        {showPendingBadge ? (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--danger-solid)] px-1.5 text-[10px] font-bold text-white tabular-nums privacy-keep shrink-0">
                            {pendingAccessCount > 99 ? "99+" : pendingAccessCount}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  );
                })}
              </nav>

              {/* Reminder Button */}
              <div
                className={cn(
                  "flex items-center rounded-xl border transition-colors",
                  pathname.startsWith("/reminder")
                    ? "border-[var(--saving-fill)] bg-[var(--saving-tint)] text-[var(--saving-text)]"
                    : "border-[var(--saving-fill)]/45 bg-[var(--saving-tint)]/80 text-[var(--saving-text)]"
                )}
              >
                <Link
                  href="/reminder"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold"
                >
                  <MdNotifications className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="flex items-center gap-2 truncate">
                    <span className="truncate">Reminder</span>
                    {dueCount > 0 ? (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--saving-fill)] px-1.5 text-[10px] font-bold text-[#1F1B16] tabular-nums privacy-keep">
                        {dueCount}
                      </span>
                    ) : null}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openPopup();
                  }}
                  aria-label="Tampilkan popup reminder"
                  className="mr-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--saving-text)] hover:bg-[var(--saving-fill)]/20"
                >
                  <MdNotificationsActive className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Freespace Summary Card */}
              {liveFreespaceAccounts.length > 0 ? (
                <Link
                  href="/wadah"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-xl border border-[var(--accent-solid)]/30 bg-[var(--accent-tint)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                      Freespace
                    </span>
                    <MdAccountBalanceWallet
                      className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1 font-display text-sm font-bold tabular-nums text-[var(--accent-text)]">
                    {formatIDR(totalFreespace)}
                  </p>
                  <div className="mt-2 pt-2 border-t border-[var(--accent-solid)]/20 space-y-1 max-h-28 overflow-y-auto pr-0.5">
                    {liveFreespaceAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[var(--text-secondary)] truncate privacy-blur">
                          {acc.name}
                        </span>
                        <span className="font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                          {formatIDR(acc.balance)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Link>
              ) : null}

              <div className="pt-1">
                <InstallPwaButton />
              </div>
            </div>

            <div className="border-t border-[var(--border-default)] p-3 space-y-1">
              <Link
                href="/tentang"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  pathname.startsWith("/tentang")
                    ? "bg-[var(--accent-tint)] text-[var(--accent-text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                <MdInfoOutline className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Tentang NERUTA</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleSignOut();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[var(--danger-text)] hover:bg-[var(--danger-tint)] transition-colors"
              >
                <MdLogout className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Route/mutation data sync, cross-tab sync, and 7-day session keepalive */}
      <HouseholdLiveSync />

      {/* Mobile Pull-to-Refresh gesture */}
      <PullToRefresh />

      {/* Auto-triggered Monthly Reminder Popup */}
      <ReminderPopup />

      {/* First-login Family Encryption Key Prompt (exempt for Super Admin) */}
      <FamilyKeyPromptModal householdName={household.name} />

      {/* Mobile + FAB Quick Action Chooser: Manual vs AI Bulk / Scan Struk */}
      <Modal
        open={mobileCatatChoiceOpen}
        onClose={() => setMobileCatatChoiceOpen(false)}
        title="Pilih Cara Mencatat"
        description="Catat satu transaksi manual atau baca banyak item sekaligus dengan AI."
        className="sm:max-w-md"
      >
        <div className="grid grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => {
              setMobileCatatChoiceOpen(false);
              window.requestAnimationFrame(() => {
                setMobileQuickOpen(true);
              });
            }}
            className="flex items-center gap-3.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-4 text-left transition-colors hover:bg-[var(--bg-subtle)] active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent-text)]">
              <MdEdit className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Catat Manual
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Input 1 transaksi Keluar, Masuk, Nabung, atau Pindah secara cepat.
              </p>
            </div>
            <MdChevronRight
              className="h-5 w-5 shrink-0 text-[var(--text-muted)]"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileCatatChoiceOpen(false);
              router.push("/transaksi/bulk");
            }}
            className="flex items-center gap-3.5 rounded-2xl border border-[var(--accent-solid)]/35 bg-[var(--accent-tint)]/55 p-4 text-left transition-colors hover:bg-[var(--accent-tint)] active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-solid)] text-white">
              <MdAutoAwesome className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Catat Massal AI / Scan Struk
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Tempel catatan WA atau foto struk belanja, otomatis dipecah per item.
              </p>
            </div>
            <MdChevronRight
              className="h-5 w-5 shrink-0 text-[var(--accent-text)]"
              aria-hidden="true"
            />
          </button>
        </div>
      </Modal>

      {/* Global Quick Add Transaction Bottom Sheet Drawer (triggered from Mobile + FAB on any page) */}
      <QuickAddModal
        open={mobileQuickOpen}
        onClose={() => setMobileQuickOpen(false)}
        defaultTab="expense"
        householdId={household.id}
        currentMember={currentMember}
        members={members}
        accounts={liveAllAccounts}
        goals={liveGoals}
        categories={liveCategories}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
