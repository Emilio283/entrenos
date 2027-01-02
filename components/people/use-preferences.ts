"use client";

import { useRef, useState, useTransition } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { lostAnswer, sendSave } from "@/lib/client/workouts";
import { setPreferences } from "@/lib/client/preferences";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string) {
  const refresh = useRefresh();
  const savingName = useRef<Changes>(undefined);
  const queued = useRef<Changes>(undefined);
  const exit = useRef<AbortController>(undefined);
  const [busy, start] = useTransition();
  const [failed, fail] = useState<boolean | "uncertain">(false);

  function flushName() {
    exit.current?.abort();
    exit.current = undefined;
    const next = queued.current;
    if (!next) return;
    queued.current = savingName.current = undefined;
    save(next);
  }

  function save(changes: Changes) {
    if (changes.name !== undefined) {
      if (savingName.current) {
        queued.current = savingName.current.name === changes.name ? undefined : changes;
        if (queued.current && !exit.current) {
          const { signal } = exit.current = new AbortController();
          window.addEventListener("pagehide", flushName, { signal });
          document.addEventListener("visibilitychange", () => {
            if (document.hidden) flushName();
          }, { signal });
        }
        return;
      }
      savingName.current = changes;
    }
    const current = () => changes.name === undefined || (savingName.current === changes && !queued.current);
    fail(false);
    start(async () => {
      try {
        await sendSave(() => setPreferences({ group, ...changes }));
        if (current()) await refresh();
      } catch (error) {
        if (current()) fail(changes.name !== undefined && lostAnswer(error) ? "uncertain" : true);
      } finally {
        if (savingName.current === changes) {
          savingName.current = undefined;
          flushName();
        }
      }
    });
  }
  // The name on its way to the server, which the page does not show yet.
  const latestName = () => (queued.current ?? savingName.current)?.name;
  return { busy, start, failed, fail, save, flushName, latestName };
}
