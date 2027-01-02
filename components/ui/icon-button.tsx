import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import styles from "./controls.module.css";

type Props = Omit<ComponentProps<"button">, "children"> & {
  label: string;
  icon: LucideIcon;
  busyLabel?: string;
};

export function IconButton({ label, icon: Icon, type = "button", className = "",
  disabled, busyLabel, ...props }: Props) {
  return (
    <button className={`${styles.icon} ${className}`} type={type} data-press="" {...props}
      disabled={disabled || !!busyLabel} aria-label={busyLabel || label}
      aria-busy={busyLabel ? true : props["aria-busy"]}>
      <Icon size={22} strokeWidth={1.75} aria-hidden />
      {busyLabel && <span className="sr-only" role="status">{busyLabel}</span>}
    </button>
  );
}
