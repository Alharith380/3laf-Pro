import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "link";
type Size = "sm" | "md" | "lg";

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  iconOnly = false,
  icon,
  children,
  className,
  disabled,
  type = "button",
  ...props
}: {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  loading?: boolean;
  iconOnly?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        styles.button,
        variant !== "primary" && styles[variant],
        size !== "md" && styles[size],
        fullWidth && styles.full,
        iconOnly && styles.iconOnly,
        className,
      )}
      {...props}
    >
      {loading ? <Icon name="spinner" size={18} className={styles.spinner} /> : icon}
      {children}
    </button>
  );
}
