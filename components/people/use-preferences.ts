"use client";

import { useState, useTransition } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { setPreferences } from "@/lib/client/preferences";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string) {
  const refresh = useRefresh();
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);

  function save(changes: Changes) {
    fail(false);
    start(async () => {
      try {
        await setPreferences({ group, ...changes });
        await refresh();
      } catch {
        fail(true);
      }
    });
  }
  return { busy, start, failed, fail, save };
}
