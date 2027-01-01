"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useText } from "@/components/language";
import { editWorkout, removeWorkout } from "@/lib/client/workouts";
import { typeName } from "@/lib/domain/group-types";
import type { GroupType, Workout } from "@/lib/domain/types";
import styles from "@/components/groups/groups.module.css";

export function Past({ group, rows, types }: {
  group: string; rows: Pick<Workout, "id" | "date" | "type">[]; types: GroupType[];
}) {
  const { t, locale } = useText();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);
  function change(id: string, type?: string) {
    start(async () => {
      fail(false);
      try {
        if (type) await editWorkout(group, id, { type });
        else await removeWorkout(group, id);
        router.refresh();
      } catch {
        fail(true);
      }
    });
  }
  return <>
    {failed && <p role="alert">{t.saveFailed}</p>}
    {rows.map(({ id, date, type }) => <div key={id} className={styles.person}>
      <label>{new Date(date + "T12:00").toLocaleDateString(locale)}
        <select disabled={busy} value={type} onChange={e => change(id, e.target.value)}>
          {[...new Set([type, ...types.filter(o => o.shown).map(o => o.id), "otro"])].map(value =>
            <option key={value} value={value}>{typeName(value, types, t.types)}</option>)}
        </select>
      </label>
      <button disabled={busy} className={styles.danger} onClick={() => {
        if (window.confirm(t.person.remove + "?")) change(id);
      }}>{t.person.remove}</button>
    </div>)}
  </>;
}
