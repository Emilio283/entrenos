"use client";

import { useRefresh } from "@/components/ui/use-refresh";
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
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

export function currentDay(today: string, timeZone?: string) {
  return timeZone ? new Intl.DateTimeFormat("en-CA", { timeZone }).format(Date.now()) : today;
}

export function watchDay(update: () => void) {
  let timer: number;
  function schedule() {
    timer = window.setTimeout(() => {
      update();
      schedule();
    }, 60000 - Date.now() % 60000);
  }
  schedule();
  document.addEventListener("visibilitychange", update);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", update);
  };
}

export function GroupProvider({ group, children }: { group: Group; children: ReactNode }) {
  const refresh = useRefresh();
  const today = useSyncExternalStore(watchDay, () => currentDay(group.today, group.timeZone), () => group.today);
  useEffect(() => {
    if (today !== group.today) void refresh({ keepDraft: true });
  }, [today, group.today, refresh]);
  useEffect(() => {
    const update = () => document.visibilityState === "visible" && !document.querySelector("[data-draft]") && refresh({ keepDraft: true });
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [refresh]);
  return <Context value={today === group.today ? group : { ...group, today }}>{children}</Context>;
}

export function useGroup() {
  const group = useContext(Context);
  if (!group) throw new Error("useGroup needs a GroupProvider");
  return group;
}
