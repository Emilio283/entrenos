"use client";

import type { ReactNode } from "react";
import { useGroup } from "./context";

export function GroupHeader({ children }: { children?: ReactNode }) {
  const { name } = useGroup();
  return <header>{name}{children}</header>;
}
