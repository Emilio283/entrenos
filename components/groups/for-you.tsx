"use client";

import { Feedback } from "@/components/ui/feedback";
import fields from "@/components/ui/field.module.css";
import { Bell } from "lucide-react";
import { useActionState, useEffectEvent, useLayoutEffect, useRef, useOptimistic, useState, startTransition } from "react";
import { setPreferences } from "@/lib/client/preferences";
import { useText } from "../language";
import { finishField } from "../people/profile-account";
import { limitLine } from "@/lib/text/limits";
import { Switch } from "../ui/switch";
import { useRefresh } from "../ui/use-refresh";
import s from "./groups.module.css";

export function useLine(line: string) {
  const [draft, write] = useState<string>();
  const [seen, mark] = useState(line);
  if (seen !== line) {
    mark(line);
    if (draft === line) write(undefined);
  }
  return { value: draft ?? line, write };
}

export function ForYou({ id, muted, line }: { id: string; muted: boolean; line: string }) {
  const { t } = useText();
  const field = useLine(line);
  const refresh = useRefresh();
  const [enabled, toggle] = useOptimistic(!muted);
  const [failed, save, saving] = useActionState(async (_: boolean, changes: { muted: boolean }) => {
    try {
      await setPreferences({ group: id, ...changes });
      await refresh();
      return false;
    } catch {
      return true;
    }
  }, false);

  const editing = useRef<string>(undefined);
  const submitted = useRef<string>(undefined);
  const pending = useRef<{ value: string; exit: AbortController }>(undefined);
  const [lineFailed, failLine] = useState(false);
  useLayoutEffect(() => {
    if (!pending.current && submitted.current === line) submitted.current = undefined;
  }, [line]);

  function flushLine() {
    const active = pending.current;
    const next = submitted.current;
    if (!active || next === undefined || active.value === next) return;
    active.exit.abort();
    void sendLine(next);
  }

  async function sendLine(value: string) {
    const active = pending.current = { value, exit: new AbortController() };
    const { signal } = active.exit;
    window.addEventListener("pagehide", flushLine, { signal });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flushLine();
    }, { signal });
    let failed = false;
    try {
      await setPreferences({ group: id, line: value });
    } catch {
      failed = true;
    }
    if (signal.aborted) return;
    active.exit.abort();
    if (submitted.current !== value) return flushLine();
    pending.current = undefined;
    if (failed) {
      submitted.current = undefined;
      failLine(true);
    } else void refresh();
  }

  function saveLine() {
    const value = editing.current;
    editing.current = undefined;
    if (value === undefined) return;
    if (value === (submitted.current ?? line)) {
      if (submitted.current === undefined) field.write(undefined);
      return;
    }
    submitted.current = value;
    failLine(false);
    if (!pending.current) void sendLine(value);
  }

  const leaving = useEffectEvent((event?: Event) => {
    saveLine();
    if (event || document.hidden) flushLine();
  });
  useLayoutEffect(() => {
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("pagehide", leaving);
      leaving();
    };
  }, []);

  return <section id="preferences" className={s.preferences}>
    <h2>{t.groups.forYou}</h2>
    <div className={s.alerts} aria-busy={saving}>
      <Bell aria-hidden />
      <Switch label={t.responses.bell} checked={enabled}
        onChange={checked => startTransition(() => { toggle(checked); save({ muted: !checked }); })} />
    </div>
    <label>{t.person.line}
      <textarea className={fields.field} rows={1} value={field.value}
        onChange={event => {
          editing.current = limitLine(event.target.value);
          field.write(editing.current);
        }}
        onKeyDown={event => {
          if (event.key !== "Escape") return;
          finishField(event, () => {
            editing.current = undefined;
            field.write(submitted.current);
          }, submitted.current ?? line);
        }}
        placeholder={t.person.blank} onBlur={saveLine} />
    </label>
    {(failed || lineFailed) && <Feedback>{t.saveFailed}</Feedback>}
  </section>;
}
