"use client";

import { Bell } from "lucide-react";
import { useActionState, useOptimistic, startTransition } from "react";
import { setPreferences } from "@/lib/client/preferences";
import { useText } from "../language";
import { finishField } from "../people/profile-account";
import { limitLine } from "@/lib/text/limits";
import { usePreferences } from "../people/use-preferences";
import { Switch } from "../ui/switch";
import { useRefresh } from "../ui/use-refresh";
import s from "./groups.module.css";

export function ForYou({ id, muted, line }: { id: string; muted: boolean; line: string }) {
  const { t } = useText();
  const { failed, save } = usePreferences(id);
  const refresh = useRefresh();
  const [enabled, toggle] = useOptimistic(!muted);
  const [error, write, busy] = useActionState(async (_: boolean, checked: boolean) => {
    try {
      await setPreferences({ group: id, muted: !checked });
      await refresh();
      return false;
    } catch {
      return true;
    }
  }, false);

  return <section id="preferences" className={s.preferences}>
    <h2>{t.groups.forYou}</h2>
    <div className={s.alerts} aria-busy={busy}>
      <Bell aria-hidden />
      <Switch label={t.responses.bell} checked={enabled}
        onChange={checked => startTransition(() => { toggle(checked); write(checked); })} />
    </div>
    <label>{t.person.line}
      <textarea rows={1} key={line} defaultValue={line}
        onKeyDown={event => { if (event.key === "Escape") finishField(event, () => {}); }}
        onChange={event => { event.target.value = limitLine(event.target.value); }}
        placeholder={t.person.blank} onBlur={event => {
          if (line !== event.target.value) save({ line: event.target.value });
        }} />
    </label>
    {(failed || error) && <p role="alert">{t.saveFailed}</p>}
  </section>;
}
