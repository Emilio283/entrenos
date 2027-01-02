"use client";

import { useRefresh } from "@/components/ui/use-refresh";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { TypeInGroup } from "@/lib/domain/group-types";
import type { Member } from "@/lib/domain/types";

type Group = {
  id: string;
  name: string;
  me: Member;
  members: Member[];
  history: Member[];
  types: TypeInGroup[];
  today: string;
  timeZone?: string;
};

const Context = createContext<Group | null>(null);

export function GroupProvider({ group, children }: { group: Group; children: ReactNode }) {
  const refresh = useRefresh();
  useEffect(() => {
    const update = () => document.visibilityState === "visible" && !document.querySelector("[data-draft]") && refresh({ keepDraft: true });
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [refresh]);
  return <Context value={group}>{children}</Context>;
}

export function useGroup() {
  const group = useContext(Context);
  if (!group) throw new Error("useGroup needs a GroupProvider");
  return group;
}
