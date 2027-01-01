"use client";

import type { ReactNode } from "react";
import { Overlay } from "./overlay";

export function Sheet({ open, ...props }: {
  open: boolean;
  onClose: () => void;
  title: string;
  kind: "bottom" | "full" | "panel";
  children: ReactNode;
}) {
  return open ? <Overlay {...props} /> : null;
}
