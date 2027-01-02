"use client";

import { saveFailure, type SaveFailure, usePreferenceSaves, useReview } from "../people/save-notice";
import { sendSave } from "@/lib/client/workouts";
import { Feedback } from "@/components/ui/feedback";
import fields from "@/components/ui/field.module.css";
import { Bell } from "lucide-react";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { setPreferences } from "@/lib/client/preferences";
import { useText } from "../language";
import { finishField } from "../people/profile-account";
import { limitLine } from "@/lib/text/limits";
import { Switch } from "../ui/switch";
import { useSaveTask } from "../ui/use-save-task";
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

export function ForYou({ id, person, muted, line }: { id: string; person?: string; muted: boolean; line: string }) {
  const { t } = useText();
  const field = useLine(line);
  const { busy: saving, start, refresh } = useSaveTask();
  const [choice, choose] = useState<boolean>();
  if (choice !== undefined && !saving && choice === !muted) choose(undefined);
  const [failed, fail] = useState(false);
  const switches = useRef(Promise.resolve());
  const latest = useRef<object>(undefined);

  function toggle(enabled: boolean) {
    const mine = latest.current = {};
    choose(enabled);
    fail(false);
    // One after the other, so that the last press is also the last one stored.
    const save = switches.current.then(async () => {
      try {
        await setPreferences({ group: id, muted: !enabled });
        if (latest.current === mine) await refresh();
      } catch {
        if (latest.current !== mine) return;
        choose(undefined);
        fail(true);
        await refresh();
      }
    });
    switches.current = save;
    void start(() => save);
  }

  const saves = usePreferenceSaves();
  const input = useRef<HTMLTextAreaElement>(null);
  const editing = useRef<string>(undefined);
  const review = useReview(person, id, id, value => {
    field.write(value);
    input.current?.focus();
  }, submitLine);
  const submitted = useRef<string>(undefined);
  const pending = useRef<{ value: string; exit: AbortController }>(undefined);
  const [lineFailed, failLine] = useState<false | SaveFailure>(false);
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
    const finish = saves?.begin(value, id);
    let outcome: SaveFailure | undefined;
    try {
      await sendSave(() => setPreferences({ group: id, line: value }));
    } catch (error) {
      outcome = saveFailure(error);
    }
    if (signal.aborted) return;
    active.exit.abort();
    if (submitted.current !== value) return flushLine();
    pending.current = undefined;
    finish?.(outcome);
    if (outcome) {
      submitted.current = undefined;
      failLine(outcome);
    } else {
      if (value === line) submitted.current = undefined;
      void refresh();
    }
  }

  function saveLine() {
    const value = editing.current;
    editing.current = undefined;
    if (value === undefined) return;
    // After a lost answer the stored phrase is unknown, so the old text is sent as well.
    if (lineFailed !== "uncertain" && value === (submitted.current ?? line)) {
      if (submitted.current === undefined) {
        field.write(undefined);
        failLine(false);
        saves?.begin(value, id)();
      }
      return;
    }
    submitLine(value);
  }

  function submitLine(value: string) {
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

  const message = failed ? t.saveFailed
    : lineFailed === "refused" || review.refused ? t.person.unsavedLine
    : lineFailed === "uncertain" ? t.camera.uncertain : lineFailed && t.saveFailed;

  return <section id="preferences" className={s.preferences}>
    <h2>{t.groups.forYou}</h2>
    <div className={s.alerts} aria-busy={saving}>
      <Bell aria-hidden />
      <Switch label={t.responses.bell} checked={choice ?? !muted} onChange={toggle} />
    </div>
    <label>{t.person.line}
      <textarea ref={input} className={fields.field} rows={1} value={field.value}
        onChange={event => {
          review.clear();
          editing.current = limitLine(event.target.value);
          field.write(editing.current);
        }}
        onKeyDown={event => {
          if (event.key !== "Escape") return;
          finishField(event, () => {
            review.clear();
            editing.current = undefined;
            field.write(submitted.current);
          }, submitted.current ?? line);
        }}
        placeholder={t.person.blank} onBlur={saveLine} />
    </label>
    {review.button}
    {message && <Feedback>{message}</Feedback>}
  </section>;
}
