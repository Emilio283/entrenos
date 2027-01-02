"use client";

import { useRef, useState, useTransition } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { lostAnswer, sendSave } from "@/lib/client/workouts";
import { setPreferences } from "@/lib/client/preferences";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string) {
  const refresh = useRefresh();
  const savingName = useRef<string>(undefined);
  const [busy, start] = useTransition();
  const [failed, fail] = useState<boolean | "uncertain">(false);

  function save(changes: Changes) {
    if (changes.name !== undefined) {
      if (savingName.current === changes.name) return;
      savingName.current = changes.name;
    }
    fail(false);
    start(async () => {
      try {
        await sendSave(() => setPreferences({ group, ...changes }));
        await refresh();
      } catch (error) {
        fail(changes.name !== undefined && lostAnswer(error) ? "uncertain" : true);
      } finally {
        if (savingName.current === changes.name) savingName.current = undefined;
      }
    });
  }
  return { busy, start, failed, fail, save };
}
