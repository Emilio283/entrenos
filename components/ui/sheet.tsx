"use client";

import type { ReactNode } from "react";

export function Sheet({ open, title, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  kind: "bottom" | "full" | "panel";
  children: ReactNode;
}) {
  return open ? <div role="dialog" aria-label={title}>{children}</div> : null;
}
