import styles from "./controls.module.css";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"button">, "children"> & { label: string; icon: LucideIcon };

export function IconButton({ label, icon: Icon, type = "button", className = "", ...props }: Props) {
  return <button className={`${styles.icon} ${className}`} aria-label={label} type={type} {...props}><Icon size={22} strokeWidth={1.75} aria-hidden /></button>;
}
