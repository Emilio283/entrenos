"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { TypeInGroup } from "@/lib/domain/group-types";
import type { Member } from "@/lib/domain/types";

type Group = {
  id: string;
  name: string;
  me: Member;
  members: Member[];
  types: TypeInGroup[];
  today: string;
  timeZone?: string;
};

const Context = createContext<Group | null>(null);

export function GroupProvider({ group, children }: { group: Group; children: ReactNode }) {
  return <Context value={group}>{children}</Context>;
}

export function useGroup() {
  const group = useContext(Context);
  if (!group) throw new Error("useGroup needs a GroupProvider");
  return group;
}
