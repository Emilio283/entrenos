"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Member } from "@/lib/domain/types";

type Group = { id: string; name: string; me: Member; members: Member[]; today: string };

const Context = createContext<Group | null>(null);

export function GroupProvider({ group, children }: { group: Group; children: ReactNode }) {
  return <Context value={group}>{children}</Context>;
}

export function useGroup() {
  const group = useContext(Context);
  if (!group) throw new Error("useGroup needs a GroupProvider");
  return group;
}
