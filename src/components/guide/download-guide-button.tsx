"use client";

import * as React from "react";
import { MdFileDownload, MdMenuBook } from "react-icons/md";
import { Button } from "@/components/ui/button";
import { downloadNerutaGuidePdf } from "@/lib/guide-pdf";

interface DownloadGuideButtonProps {
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "sm" | "default" | "lg";
  label?: string;
  className?: string;
}

export function DownloadGuideButton({
  variant = "default",
  size = "default",
  label = "Download Panduan Pengguna (PDF)",
  className,
}: DownloadGuideButtonProps) {
  const [busy, setBusy] = React.useState(false);

  const handleDownload = async () => {
    setBusy(true);
    try {
      await downloadNerutaGuidePdf();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={() => void handleDownload()}
      disabled={busy}
      className={className}
    >
      {busy ? (
        <MdMenuBook className="h-4 w-4 animate-pulse shrink-0" aria-hidden="true" />
      ) : (
        <MdFileDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{busy ? "Menyiapkan PDF..." : label}</span>
    </Button>
  );
}
