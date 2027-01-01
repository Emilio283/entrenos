"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setPreferences } from "@/lib/client/preferences";
import { useText } from "../language";
import { useUndo } from "../ui/undo";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string) {
  const { t } = useText();
  const router = useRouter();
  const undo = useUndo();
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);

  function save(changes: Changes, previous?: Changes) {
    fail(false);
    start(async () => {
      try {
        await setPreferences({ group, ...changes });
        if (previous) undo(t.person.saved, async () => {
          await setPreferences({ group, ...previous });
          router.refresh();
        });
        router.refresh();
      } catch {
        fail(true);
      }
    });
  }
  return { busy, start, failed, fail, save };
}
