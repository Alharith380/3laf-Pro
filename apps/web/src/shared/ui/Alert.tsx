import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon, type IconName } from "./Icon";
import styles from "./Alert.module.css";

const icons: Record<string, IconName> = { info: "info", success: "check", warning: "alert", danger: "alert" };

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(styles.alert, styles[tone], className)} role={tone === "danger" ? "alert" : "status"}>
      <Icon name={icons[tone]} size={18} />
      <div>{title && <b className={styles.title}>{title}</b>}{children}</div>
    </div>
  );
}
