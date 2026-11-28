import { cn } from "../lib/cn";

export type MaterialKind = "corn" | "barley" | "bran" | "soy";

/** Flat brand-colour tile backgrounds (corn / barley / bran+soy). */
const TINT: Record<MaterialKind, string> = {
  corn: "#F8EBC8",
  barley: "#F1EEE0",
  bran: "#E6EADD",
  soy: "#E6EADD",
};

/** Maps an existing item name to its tile; unknown names fall back to the bran sack. */
export function materialFor(label?: string): MaterialKind {
  const text = (label ?? "").toLowerCase();
  if (/(corn|ذرة|玉米)/.test(text)) return "corn";
  if (/(barley|شعير)/.test(text)) return "barley";
  if (/(soy|صويا|كسب)/.test(text)) return "soy";
  if (/(bran|نخالة)/.test(text)) return "bran";
  return "bran";
}

function Art({ kind }: { kind: MaterialKind }) {
  if (kind === "corn") {
    return (
      <>
        <path d="M14 40c-4-6-4-14 1-20 4 6 4 14-1 20Z" fill="#467048" />
        <path d="M34 40c4-6 4-14-1-20-4 6-4 14 1 20Z" fill="#AAB883" />
        <path d="M24 8c5 5 7 12 7 19s-2 13-7 15c-5-2-7-8-7-15s2-14 7-19Z" fill="#DEAE48" />
        <g fill="#FCFBF1" opacity=".75">
          <circle cx="21" cy="16" r="1.5" /><circle cx="27" cy="16" r="1.5" />
          <circle cx="21" cy="23" r="1.5" /><circle cx="27" cy="23" r="1.5" />
          <circle cx="21" cy="30" r="1.5" /><circle cx="27" cy="30" r="1.5" />
        </g>
      </>
    );
  }
  if (kind === "barley") {
    return (
      <>
        <path d="M24 42V14" stroke="#467048" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M24 16c-5-1-8-4-9-9 5 1 8 4 9 9Zm0 0c5-1 8-4 9-9-5 1-8 4-9 9Z" fill="#DEAE48" />
        <path d="M24 26c-5-1-8-4-9-9 5 1 8 4 9 9Zm0 0c5-1 8-4 9-9-5 1-8 4-9 9Z" fill="#CCBF9D" />
        <path d="M24 36c-5-1-8-4-9-9 5 1 8 4 9 9Zm0 0c5-1 8-4 9-9-5 1-8 4-9 9Z" fill="#DEAE48" />
        <path d="M24 10c1.6 1.6 1.6 4.4 0 6-1.6-1.6-1.6-4.4 0-6Z" fill="#467048" />
      </>
    );
  }
  if (kind === "soy") {
    return (
      <>
        <path d="M10 34c2-10 10-18 22-20 2 10-4 20-14 23-4 1-7-1-8-3Z" fill="#AAB883" />
        <circle cx="20" cy="27" r="4" fill="#FCFBF1" />
        <circle cx="27" cy="21" r="4" fill="#FCFBF1" />
        <circle cx="15" cy="32" r="3" fill="#FCFBF1" />
      </>
    );
  }
  return (
    <>
      <path d="M13 18h22l3 20a4 4 0 0 1-4 5H14a4 4 0 0 1-4-5l3-20Z" fill="#CCBF9D" />
      <path d="M13 18c2-4 6-6 11-6s9 2 11 6H13Z" fill="#E6EADD" />
      <path d="M20 12h8l-1 6h-6l-1-6Z" fill="#335441" />
      <g fill="#335441" opacity=".7">
        <circle cx="19" cy="30" r="1.4" /><circle cx="25" cy="34" r="1.4" />
        <circle cx="30" cy="29" r="1.4" /><circle cx="22" cy="39" r="1.4" />
      </g>
    </>
  );
}

/** Small flat material tile (tables 36px, cards/details 64–72px). Decorative by default. */
export function MaterialIcon({
  kind = "bran",
  size = 36,
  label,
  className,
}: {
  kind?: MaterialKind;
  size?: number;
  /** Provide only when the tile itself carries the meaning (then it is not aria-hidden). */
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("material-tile", className)}
      style={{ width: size, height: size, background: TINT[kind] }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 48 48" width={Math.round(size * 0.78)} height={Math.round(size * 0.78)} focusable="false">
        <Art kind={kind} />
      </svg>
    </span>
  );
}
