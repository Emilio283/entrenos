import type { ComponentProps } from "react";
import { Loading } from "./loading";
import styles from "./controls.module.css";

type Props = ComponentProps<"button"> & {
  kind?: "primary" | "quiet" | "danger" | "choice" | "row" | "icon";
  busyLabel?: string;
};

export function Button({ kind = "primary", type = "button", className = "", children,
  busyLabel, disabled, ...props }: Props) {
  const icon = kind === "icon";
  const choice = kind === "choice" && typeof children === "string";
  return (
    <button className={`${icon ? styles.icon : styles.button} ${className}`} type={type} data-kind={icon ? undefined : kind} data-press=""
      data-label={choice ? children : undefined} {...props} disabled={disabled || !!busyLabel}
      aria-label={busyLabel ? icon ? busyLabel : undefined : props["aria-label"]} aria-busy={busyLabel ? true : props["aria-busy"]}>
      {busyLabel ? <>
        {!icon && <span className={styles.reserve} aria-hidden>{children}</span>}
        <Loading size={18} button={icon ? "icon" : "label"}>{icon ? children : busyLabel}</Loading>
      </> : choice ? <span>{children}</span> : children}
    </button>
  );
}
