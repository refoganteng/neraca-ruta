"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MdAdd,
  MdArrowForward,
  MdDeleteOutline,
  MdEdit,
  MdEventRepeat,
  MdNotifications,
  MdNotificationsActive,
  MdNotificationsOff,
  MdRestore,
} from "react-icons/md";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import {
  ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { APP_TIMEZONE, cn } from "@/lib/utils";
import {
  makeDefaultReminder,
  REMINDER_ACTION_PRESETS,
} from "@/lib/reminders";
import { useReminders } from "@/components/reminders/reminder-provider";
import type { ReminderItem } from "@/types/database";

interface RemindersClientProps {
  householdId: string;
}

const DAY_PRESETS = [
  { label: "Rutin (1, 14, 28)", days: [1, 14, 28] },
  { label: "Awal Bulan (1-5)", days: [1, 2, 3, 4, 5] },
  { label: "Tengah Bulan (15)", days: [15] },
  { label: "Akhir Bulan (28-31)", days: [28, 29, 30, 31] },
] as const;

const ALL_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function RemindersClient({ householdId }: RemindersClientProps) {
  const router = useRouter();
  const {
    hydrated,
    tableReady,
    reminders,
    setReminders,
    dueToday,
    todayDay,
    isDismissedToday,
    resetDismissed,
  } = useReminders();

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [selectedDays, setSelectedDays] = React.useState<number[]>([1, 14, 28]);
  const [actionPath, setActionPath] = React.useState<string>("/wadah");
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [pageError, setPageError] = React.useState<string | null>(null);

  const todayFormatted = React.useMemo(() => {
    if (!hydrated) return "";
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: APP_TIMEZONE,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }, [hydrated]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setSelectedDays([1, 14, 28]);
    setActionPath("/cepat");
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ReminderItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setDescription(item.description);
    setSelectedDays([...item.days]);
    setActionPath(item.action_path || "__none__");
    setErrorMsg(null);
    setModalOpen(true);
  };

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg("Judul reminder wajib diisi.");
      return;
    }
    if (selectedDays.length === 0) {
      setErrorMsg("Pilih minimal 1 tanggal pengingat.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setPageError(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const resolvedPath = actionPath === "__none__" ? "" : actionPath;
      const preset = REMINDER_ACTION_PRESETS.find((p) => p.path === resolvedPath);
      const resolvedLabel = resolvedPath ? preset?.label ?? "Buka Halaman" : "";
      const cleanDays = Array.from(new Set(selectedDays)).sort((a, b) => a - b);

      if (editingId && editingId !== "default-balancing-freespace") {
        const { data, error } = await supabase
          .from("reminders")
          .update({
            title: title.trim(),
            description: description.trim(),
            days: cleanDays,
            action_path: resolvedPath,
            action_label: resolvedLabel,
          })
          .eq("id", editingId)
          .select("*")
          .single();

        if (error) throw new Error(error.message);
        setReminders((prev) =>
          prev.map((r) => (r.id === editingId ? (data as ReminderItem) : r))
        );
      } else {
        const { data, error } = await supabase
          .from("reminders")
          .insert({
            household_id: householdId,
            title: title.trim(),
            description: description.trim(),
            days: cleanDays,
            action_path: resolvedPath,
            action_label: resolvedLabel,
            is_enabled: true,
            is_default: editingId === "default-balancing-freespace",
            created_by: user?.id ?? null,
          })
          .select("*")
          .single();

        if (error) throw new Error(error.message);
        setReminders((prev) =>
          editingId === "default-balancing-freespace"
            ? prev.map((r) =>
                r.id === editingId ? (data as ReminderItem) : r
              )
            : [...prev, data as ReminderItem]
        );
      }

      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan reminder."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (item: ReminderItem) => {
    setPageError(null);
    const nextEnabled = !item.is_enabled;
    const supabase = createClient();
    const { error } = await supabase
      .from("reminders")
      .update({ is_enabled: nextEnabled })
      .eq("id", item.id);

    if (error) {
      setPageError(error.message);
      return;
    }

    setReminders((prev) =>
      prev.map((r) =>
        r.id === item.id ? { ...r, is_enabled: nextEnabled } : r
      )
    );
    router.refresh();
  };

  const handleDelete = async (item: ReminderItem) => {
    if (!window.confirm(`Hapus reminder "${item.title}" untuk seluruh rumah tangga?`)) {
      return;
    }
    setPageError(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("reminders")
      .delete()
      .eq("id", item.id);

    if (error) {
      setPageError(error.message);
      return;
    }

    setReminders((prev) => prev.filter((r) => r.id !== item.id));
    router.refresh();
  };

  const handleResetDefault = async () => {
    if (
      !window.confirm(
        "Tambahkan ulang reminder bawaan (Cek Balancing Freespace tgl 1, 14, 28)?"
      )
    ) {
      return;
    }
    setPageError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const def = makeDefaultReminder(householdId);

    const { data, error } = await supabase
      .from("reminders")
      .insert({
        household_id: householdId,
        title: def.title,
        description: def.description,
        days: def.days,
        action_path: def.action_path,
        action_label: def.action_label,
        is_enabled: true,
        is_default: true,
        created_by: user?.id ?? null,
      })
      .select("*")
      .single();

    if (error) {
      setPageError(error.message);
      return;
    }

    setReminders((prev) => [...prev, data as ReminderItem]);
    resetDismissed();
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Reminder Rumah Tangga
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Reminder disimpan bersama untuk seluruh anggota rumah tangga (suami, istri, dll.). Status tutup popup harian berlaku per perangkat.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetDefault}
            disabled={!tableReady}
            title="Tambah ulang reminder bawaan"
          >
            <MdRestore className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah Bawaan
          </Button>
          <Button type="button" onClick={openCreateModal} disabled={!tableReady}>
            <MdAdd className="h-4 w-4" aria-hidden="true" />
            Tambah Reminder
          </Button>
        </div>
      </div>

      {!tableReady ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--saving-fill)]/40 bg-[var(--saving-tint)] p-4 text-xs text-[var(--saving-text)] space-y-1"
        >
          <p className="font-semibold">
            Tabel <code className="font-mono">public.reminders</code> belum dibuat di Supabase.
          </p>
          <p className="text-[var(--text-secondary)]">
            Jalankan file migrasi{" "}
            <code className="font-mono">
              supabase/migrations/20261129000002_reminders.sql
            </code>{" "}
            di Supabase SQL Editor agar reminder bisa disimpan dan disinkronkan ke seluruh anggota rumah tangga.
          </p>
        </div>
      ) : null}

      {pageError ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3.5 text-xs text-[var(--danger-text)]"
        >
          {pageError}
        </div>
      ) : null}

      {/* Today Status Banner */}
      <Card
        className={cn(
          "border",
          dueToday.length > 0
            ? "border-[var(--saving-fill)]/40 bg-[var(--saving-tint)]/55"
            : "border-[var(--border-default)]"
        )}
      >
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
                dueToday.length > 0
                  ? "bg-[var(--saving-fill)]/20 text-[var(--saving-text)]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              )}
            >
              <MdNotificationsActive className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {todayFormatted || "Memuat tanggal hari ini..."}
              </p>
              <p className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">
                {dueToday.length > 0
                  ? `Ada ${dueToday.length} reminder aktif hari ini (tanggal ${todayDay}).`
                  : `Tidak ada reminder terjadwal untuk tanggal ${todayDay || "-"}.`}
              </p>
              {dueToday.length > 0 && isDismissedToday ? (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Popup hari ini sudah ditandai dicek di perangkat ini. Anda bisa menampilkannya lagi kapan saja.
                </p>
              ) : null}
            </div>
          </div>

          {dueToday.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetDismissed}
            >
              <MdNotifications className="h-3.5 w-3.5" aria-hidden="true" />
              Tampilkan Popup Sekarang
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {/* Reminder List */}
      {reminders.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Belum ada reminder tersimpan
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Tambahkan reminder bulanan agar seluruh anggota rumah tangga tidak lupa cek balancing atau bayar tagihan rutin.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              disabled={!tableReady}
            >
              <MdAdd className="h-4 w-4" aria-hidden="true" />
              Tambah Reminder
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {reminders.map((r) => {
            const isDueNow = hydrated && r.is_enabled && r.days.includes(todayDay);
            return (
              <Card
                key={r.id}
                className={cn(
                  "transition-opacity",
                  !r.is_enabled && "opacity-65"
                )}
              >
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {r.title}
                      </h2>
                      {r.is_default ? (
                        <Badge variant="neutral">Bawaan</Badge>
                      ) : null}
                      {isDueNow ? (
                        <Badge variant="saving">Aktif Hari Ini</Badge>
                      ) : !r.is_enabled ? (
                        <Badge variant="neutral">Nonaktif</Badge>
                      ) : null}
                    </div>

                    {r.description ? (
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                        {r.description}
                      </p>
                    ) : null}

                    {/* Day Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] mr-1">
                        <MdEventRepeat className="h-3.5 w-3.5" aria-hidden="true" />
                        Setiap tanggal:
                      </span>
                      {r.days.map((d) => {
                        const isToday = hydrated && d === todayDay;
                        return (
                          <span
                            key={d}
                            className={cn(
                              "inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md text-[11px] font-semibold tabular-nums privacy-keep border",
                              isToday && r.is_enabled
                                ? "border-[var(--saving-fill)] bg-[var(--saving-tint)] text-[var(--saving-text)]"
                                : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                            )}
                          >
                            {d}
                          </span>
                        );
                      })}
                    </div>

                    {r.action_path ? (
                      <div className="pt-1">
                        <Link
                          href={r.action_path}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                        >
                          {r.action_label || r.action_path}
                          <MdArrowForward className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    ) : null}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant={r.is_enabled ? "outline" : "ghost"}
                      size="sm"
                      onClick={() => handleToggleEnabled(r)}
                      disabled={!tableReady}
                      className="text-xs"
                    >
                      {r.is_enabled ? (
                        <>
                          <MdNotificationsOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Nonaktifkan
                        </>
                      ) : (
                        <>
                          <MdNotifications className="h-3.5 w-3.5" aria-hidden="true" />
                          Aktifkan
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => openEditModal(r)}
                      disabled={!tableReady}
                      aria-label={`Edit reminder ${r.title}`}
                    >
                      <MdEdit className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(r)}
                      disabled={!tableReady}
                      aria-label={`Hapus reminder ${r.title}`}
                      className="hover:bg-[var(--danger-tint)] hover:text-[var(--danger-text)]"
                    >
                      <MdDeleteOutline className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Reminder" : "Tambah Reminder Baru"}
        description="Reminder ini akan tampil otomatis untuk seluruh anggota rumah tangga di tanggal yang dipilih."
        className="sm:max-w-lg"
      >
        <form onSubmit={handleSaveReminder} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rem-title">Judul Reminder</Label>
            <Input
              id="rem-title"
              required
              placeholder="Contoh: Beli token listrik bulanan"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rem-desc">Catatan / Pesan Pengingat (Opsional)</Label>
            <Input
              id="rem-desc"
              placeholder="Contoh: Beli token listrik Rp 200.000 di awal bulan"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label>Tanggal Pengingat (Setiap Bulan)</Label>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums privacy-keep">
                {selectedDays.length} tanggal dipilih
              </span>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {DAY_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSelectedDays([...preset.days])}
                  className="rounded-full border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--accent-tint)] hover:text-[var(--accent-text)] hover:border-[var(--accent-solid)]/40 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* 1..31 Grid Picker */}
            <div className="grid grid-cols-7 gap-1.5 pt-1">
              {ALL_DAYS.map((day) => {
                const active = selectedDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={cn(
                      "h-8 rounded-lg border text-xs font-semibold tabular-nums privacy-keep transition-colors",
                      active
                        ? "border-[var(--accent-solid)] bg-[var(--accent-solid)] text-white"
                        : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Tombol Aksi di Popup</Label>
            <ShadcnSelect
              value={actionPath || "__none__"}
              onValueChange={setActionPath}
            >
              <SelectTrigger>
                <SelectValue placeholder="Pilih halaman tujuan" />
              </SelectTrigger>
              <SelectContent>
                {REMINDER_ACTION_PRESETS.map((p) => (
                  <SelectItem key={p.path || "__none__"} value={p.path || "__none__"}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </ShadcnSelect>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger-text)]"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Reminder"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
