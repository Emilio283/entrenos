"use client";

import { Feedback } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { useText } from "../language";
import { finishField } from "../people/profile-account";
import { usePreferences } from "../people/use-preferences";
import { Button } from "../ui/button";
import s from "../people/account.module.css";

export function ForYou({ id, muted, line }: { id: string; muted: boolean; line: string }) {
  const { t } = useText();
  const { busy, failed, save } = usePreferences(id);
  return <section id="preferences" className={s.preferences}>
    <h2>{t.groups.forYou}</h2>
    <Button kind="quiet" className={s.row} disabled={busy} role="switch" aria-checked={!muted}
      onClick={() => save({ muted: !muted }, { muted })}>
      {muted ? t.person.muted : t.person.alerts}
    </Button>
    <label className={s.field}>{t.person.line}
      <input className={field.field} onKeyDown={event => finishField(event, () => {})} key={line} defaultValue={line}
        placeholder={t.person.blank} maxLength={280} onBlur={event => {
          if (line !== event.target.value) save({ line: event.target.value }, { line });
        }} />
    </label>
    {failed && <Feedback>{t.saveFailed}</Feedback>}
  </section>;
}
