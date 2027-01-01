import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & { kind?: "primary" | "quiet" };

export function Button({ kind = "primary", type = "button", ...props }: Props) {
  return <button data-kind={kind} type={type} {...props} />;
}
