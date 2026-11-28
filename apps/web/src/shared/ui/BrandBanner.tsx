import { cn } from "../lib/cn";
import styles from "./BrandBanner.module.css";

/**
 * Code-based replacement for the exported Figma banner images.
 * The illustration is inline SVG so it scales, themes and localises without assets.
 */
function GrainField({ variant }: { variant: "hero" | "story" }) {
  if (variant === "story") {
    return (
      <svg className={styles.art} viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="1200" height="360" fill="#F6F3E4" />
        <circle cx="1010" cy="70" r="42" fill="#DEAE48" opacity=".8" />
        <path d="M0 200c180-34 300 22 460-8s300 16 460-14 250 8 280 2v180H0V200Z" fill="#335441" />
        {Array.from({ length: 46 }).map((_, i) => {
          const x = 20 + i * 26;
          const h = 30 + (i % 5) * 9;
          return (
            <g key={i} stroke="#AAB883" strokeWidth="1.4" opacity={0.42 + (i % 4) * 0.1}>
              <path d={`M${x} 230v-${h}`} />
              <path d={`M${x} ${230 - h}c-7 0-11-5-11-12 7 0 11 5 11 12Zm0 0c7 0 11-5 11-12-7 0-11 5-11 12Z`} />
            </g>
          );
        })}
      </svg>
    );
  }
  return (
    <svg className={styles.art} viewBox="0 0 1200 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx="1010" cy="90" r="130" fill="#467048" opacity=".55" />
      <path d="M0 150c160-26 260 18 420-6s280 12 440-12 260 4 340 0v48H0v-30Z" fill="#335441" opacity=".9" />
      {Array.from({ length: 38 }).map((_, i) => {
        const x = 30 + i * 31;
        return <path key={i} d={`M${x} 168v-${26 + (i % 4) * 8}m0 0c-5 0-8-4-8-9 5 0 8 4 8 9Zm0 0c5 0 8-4 8-9-5 0-8 4-8 9Z`} stroke="#CCBF9D" strokeWidth="1.3" opacity=".55" fill="none" />;
      })}
    </svg>
  );
}

export function BrandBanner({
  variant = "hero",
  eyebrow,
  title,
  subtitle,
  className,
}: {
  variant?: "hero" | "story";
  eyebrow?: string;
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <section className={cn(styles.banner, styles[variant], className)} aria-label={title}>
      <GrainField variant={variant} />
      <div className={styles.content}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h2 className={styles.title}>{title}</h2>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
    </section>
  );
}
