"use client";

import type { ReactNode, RefObject } from "react";
import { Overlay } from "./overlay";

export function Sheet({ open, ...props }: {
  open: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  title: string;
  kind: "bottom" | "full" | "panel";
  children: ReactNode;
}) {
  return open ? <Overlay {...props} /> : null;
}
