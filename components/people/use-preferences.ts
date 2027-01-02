"use client";

import { usePreferenceSaves } from "./save-notice";
import { useRef, useState } from "react";
import { useSaveTask } from "@/components/ui/use-save-task";
import { lostAnswer, sendSave } from "@/lib/client/workouts";
import { setPreferences } from "@/lib/client/preferences";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string) {
  const saves = usePreferenceSaves();
  const { busy, start, refresh } = useSaveTask();
  const savingName = useRef<Changes>(undefined);
  const queued = useRef<Changes>(undefined);
  const exit = useRef<AbortController>(undefined);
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
    const finish = changes.name !== undefined ? saves?.begin(changes.name) : undefined;
    const current = () => changes.name === undefined || (savingName.current === changes && !queued.current);
    fail(false);
    return start(async () => {
      try {
        await sendSave(() => setPreferences({ group, ...changes, name: changes.name?.trim() }));
        if (current()) {
          finish?.();
          await refresh();
        }
      } catch (error) {
        if (current()) {
          const failure = changes.name !== undefined && lostAnswer(error) ? "uncertain" : true;
          finish?.(failure, error);
          fail(failure);
        }
      } finally {
        if (savingName.current === changes) {
          savingName.current = undefined;
          flushName();
        }
      }
    });
  }
  // The name on its way to the server, which the page does not show yet.
  const latestName = () => (queued.current ?? savingName.current)?.name?.trim();
  return { busy, start, failed, fail, save, flushName, latestName };
}
