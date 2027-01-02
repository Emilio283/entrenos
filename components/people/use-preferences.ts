"use client";

import { useState, useTransition } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { lostAnswer, sendSave } from "@/lib/client/workouts";
import { setPreferences } from "@/lib/client/preferences";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string) {
  const refresh = useRefresh();
  const [busy, start] = useTransition();
  const [failed, fail] = useState<boolean | "uncertain">(false);

  async function persist(changes: Changes) {
    fail(false);
    try {
      await sendSave(() => setPreferences({ group, ...changes }));
      return true;
    } catch (error) {
      fail(changes.name !== undefined && lostAnswer(error) ? "uncertain" : true);
      return false;
    }
  }

  function save(changes: Changes) {
    start(async () => {
      if (await persist(changes)) await refresh();
    });
  }
  return { busy, start, failed, fail, save, persist };
}
