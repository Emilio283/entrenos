"use client";

import { Feedback } from "@/components/ui/feedback";
import fields from "@/components/ui/field.module.css";
import { Bell } from "lucide-react";
import { useActionState, useOptimistic, useState, startTransition } from "react";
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
  const [failed, save, saving] = useActionState(async (_: boolean, changes: { line: string } | { muted: boolean }) => {
    try {
      await setPreferences({ group: id, ...changes });
      await refresh();
      return false;
    } catch {
      return true;
    }
  }, false);

  return <section id="preferences" className={s.preferences}>
    <h2>{t.groups.forYou}</h2>
    <div className={s.alerts} aria-busy={saving}>
      <Bell aria-hidden />
      <Switch label={t.responses.bell} checked={enabled}
        onChange={checked => startTransition(() => { toggle(checked); save({ muted: !checked }); })} />
    </div>
    <label>{t.person.line}
      <textarea className={fields.field} rows={1} value={field.value} onChange={event => field.write(limitLine(event.target.value))}
        onKeyDown={event => { if (event.key === "Escape") finishField(event, () => field.write(undefined), line); }}
        placeholder={t.person.blank} onBlur={event => {
          const value = event.target.value;
          if (saving || line !== value) startTransition(() => save({ line: value }));
          else field.write(undefined);
        }} />
    </label>
    {failed && <Feedback>{t.saveFailed}</Feedback>}
  </section>;
}
