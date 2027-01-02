"use client";

import { Bell } from "lucide-react";
import { useActionState, useOptimistic, startTransition } from "react";
import { setPreferences } from "@/lib/client/preferences";
import { useText } from "../language";
import { finishField } from "../people/profile-account";
import { usePreferences } from "../people/use-preferences";
import { Switch } from "../ui/switch";
import { useRefresh } from "../ui/use-refresh";
import { useUndo } from "../ui/undo";
import s from "./groups.module.css";

export function ForYou({ id, muted, line }: { id: string; muted: boolean; line: string }) {
  const { t, locale } = useText();
  const { failed, save } = usePreferences(id);
  const refresh = useRefresh();
  const offer = useUndo();
  const [enabled, toggle] = useOptimistic(!muted);
  const [error, write, busy] = useActionState(async (_: boolean, checked: boolean) => {
    try {
      await setPreferences({ group: id, muted: !checked });
      offer(t.person.saved, async () => {
        await setPreferences({ group: id, muted: checked });
        await refresh();
      });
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
      <Switch label={locale.startsWith("es") ? "Notificaciones" : "Notifications"} checked={enabled}
        onChange={checked => startTransition(() => { toggle(checked); write(checked); })} />
    </div>
    <label>{t.person.line}
      <input type="text" onKeyDown={event => finishField(event, () => {})} key={line} defaultValue={line}
        placeholder={t.person.blank} maxLength={280} onBlur={event => {
          if (line !== event.target.value) save({ line: event.target.value }, { line });
        }} />
    </label>
    {(failed || error) && <p role="alert">{t.saveFailed}</p>}
  </section>;
}
