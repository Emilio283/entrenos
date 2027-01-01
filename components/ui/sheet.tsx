"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { Overlay } from "./overlay";

export function Sheet({ open, ...props }: {
  open: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  title: string;
  kind: "bottom" | "full" | "panel";
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  return mounted ? <Overlay active={open} {...props} /> : null;
}
