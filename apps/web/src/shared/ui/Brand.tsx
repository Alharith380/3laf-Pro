"use client";

import { useState } from "react";
import { BRAND_NAME } from "../lib/brand";
import { cn } from "../lib/cn";
import styles from "./Brand.module.css";

const [BRAND_FIRST, ...BRAND_REST] = BRAND_NAME.split(" ");

/** Brand mark: the supplied logo-mark.png, with a text fallback if it fails to load. */
export function BrandMark({ size = 38, className }: { size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className={cn(styles.markFallback, className)} style={{ width: size, height: size }} aria-hidden="true">
        {BRAND_FIRST.slice(0, 1)}
      </span>
    );
  }
  return (
    <img
      src="/brand/logo-mark.png"
      alt=""
      width={size}
      height={size}
      className={cn(styles.mark, className)}
      onError={() => setFailed(true)}
    />
  );
}

/** Full supplied logo (logo-full.png). Never redrawn or recoloured. */
export function BrandFull({ className, height = 170 }: { className?: string; height?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Brand className={className} />;
  return (
    <img
      src="/brand/logo-full.png"
      alt={BRAND_NAME}
      className={cn(styles.full, className)}
      style={{ height }}
      onError={() => setFailed(true)}
    />
  );
}

export function Brand({
  subtitle = "حلقة وصل، وتجارة أوثق",
  compact = false,
  dark = false,
  markSize,
  className,
  onClick,
}: {
  subtitle?: string;
  compact?: boolean;
  dark?: boolean;
  /** Overrides the logo mark size (presentational only). */
  markSize?: number;
  className?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <BrandMark size={markSize ?? (compact ? 30 : 38)} />
      <span className={styles.words}>
        <span className={styles.name} dir="ltr">
          {BRAND_FIRST}
          {BRAND_REST.length > 0 && <span> {BRAND_REST.join(" ")}</span>}
        </span>
        {subtitle && <small className={styles.sub}>{subtitle}</small>}
      </span>
    </>
  );
  if (onClick) {
    return <button type="button" onClick={onClick} className={cn(styles.brand, compact && styles.compact, dark && styles.dark, className)}>{content}</button>;
  }
  return <div className={cn(styles.brand, compact && styles.compact, dark && styles.dark, className)}>{content}</div>;
}
