import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        neutral: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
        default: "bg-[var(--accent-solid)] text-white",
        secondary: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
        outline:
          "border border-[var(--border-default)] bg-transparent text-[var(--text-primary)]",
        income: "bg-[var(--accent-tint)] text-[var(--accent-text)]",
        saving: "bg-[var(--saving-tint)] text-[var(--saving-text)]",
        expense: "bg-[var(--expense-tint)] text-[var(--expense-text)]",
        danger: "bg-[var(--danger-tint)] text-[var(--danger-text)]",
        destructive: "bg-[var(--danger-tint)] text-[var(--danger-text)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { badgeVariants };
