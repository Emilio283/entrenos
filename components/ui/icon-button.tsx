import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "./button";

type Props = Omit<ComponentProps<"button">, "children"> & {
  label: string;
  icon: LucideIcon;
  busyLabel?: string;
};

export function IconButton({ label, icon: Icon, ...props }: Props) {
  return (
    <Button kind="icon" {...props} aria-label={label}>
      <Icon size={22} strokeWidth={1.75} aria-hidden />
    </Button>
  );
}
