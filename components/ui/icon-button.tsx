import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"button">, "children"> & { label: string; icon: LucideIcon };

export function IconButton({ label, icon: Icon, type = "button", ...props }: Props) {
  return <button aria-label={label} type={type} {...props}><Icon aria-hidden /></button>;
}
