"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { setPreferences } from "@/lib/client/preferences";
import { useText } from "../language";
import { useUndo } from "../ui/undo";

type Changes = Parameters<typeof setPreferences>[0];

export function usePreferences(group?: string, language?: Changes["language"]) {
  const { t } = useText();
  const refresh = useRefresh();
  const undo = useUndo();
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);
  const languageUndo = useRef<{ target: Changes["language"]; revert: () => Promise<void> } | null>(null);

  useEffect(() => {
    const pending = languageUndo.current;
    if (!pending || pending.target !== language) return;
    languageUndo.current = null;
    undo(t.person.saved, pending.revert);
  }, [language, t.person.saved, undo]);

  function save(changes: Changes, previous?: Changes) {
    fail(false);
    start(async () => {
      try {
        await setPreferences({ group, ...changes });
        if (previous) {
          const revert = async () => {
            await setPreferences({ group, ...previous });
            await refresh();
          };
          if (changes.language !== undefined && changes.language !== language) {
            languageUndo.current = { target: changes.language, revert };
          } else undo(t.person.saved, revert);
        }
        await refresh();
      } catch {
        fail(true);
      }
    });
  }
  return { busy, start, failed, fail, save };
}
