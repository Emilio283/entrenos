import styles from "./controls.module.css";
import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & { kind?: "primary" | "quiet" };

export function Button({ kind = "primary", type = "button", className = "", ...props }: Props) {
  return <button className={`${styles.button} ${className}`} data-kind={kind} type={type} {...props} />;
}
