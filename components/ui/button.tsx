import type { ComponentProps } from "react";
import styles from "./controls.module.css";

type Props = ComponentProps<"button"> & {
  kind?: "primary" | "quiet" | "danger" | "choice" | "row";
  busyLabel?: string;
};

export function Button({ kind = "primary", type = "button", className = "", children,
  busyLabel, disabled, ...props }: Props) {
  const choice = kind === "choice" && typeof children === "string";
  return (
    <button className={`${styles.button} ${className}`} type={type} data-kind={kind} data-press=""
      data-label={choice ? children : undefined} {...props} disabled={disabled || !!busyLabel}
      aria-label={busyLabel || props["aria-label"]} aria-busy={busyLabel ? true : props["aria-busy"]}>
      {busyLabel ? <>
        <span className={styles.reserve} aria-hidden>{children}</span>
        <span className={styles.progress} role="status">{busyLabel}</span>
      </> : choice ? <span>{children}</span> : children}
    </button>
  );
}
