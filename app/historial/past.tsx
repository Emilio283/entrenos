"use client";

import { Feedback } from "@/components/ui/feedback";
import Image from "next/image";
import { Check, ChevronRight } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useOverlayBack } from "@/components/ui/track-back";
import { useRefresh } from "@/components/ui/use-refresh";
import { useText } from "@/components/language";
import { Heading } from "@/components/people/account-options";
import { Button } from "@/components/ui/button";
import { useGone } from "@/components/ui/undo";
import { updatePast } from "./actions";
import { typeName, typePicture } from "@/lib/domain/group-types";
import s from "@/components/people/account.module.css";
import { historyDate, type pastGroups } from "./history";

type Groups = ReturnType<typeof pastGroups>;
type Row = Groups[number]["rows"][number];

function picture(row: Row, group: string) {
  return row.photo ? "/historial/foto/" + encodeURIComponent(row.photo) : typePicture(row.type, [], group);
}

export function Past({ groups }: { groups: Groups }) {
  const { t, locale } = useText();
  const refresh = useRefresh();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);
  const [selection, select] = useState<{ group: string; id: string }>();
  const entries: { group: Groups[number]; row?: Row }[] = groups.flatMap(group =>
    [{ group }, ...group.rows.map(row => ({ group, row }))]);
  const list = useGone(entries, entry => entry.group.id + ":" + (entry.row?.id ?? ""));
  const [deleting, confirm] = useState(false);
  const group = groups.find(g => g.id === selection?.group);
  const row = group?.rows.find(w => w.id === selection?.id);
  const date = (value: string) => historyDate(value, locale);
  function cancelDelete() {
    if (busy) return;
    confirm(false);
    fail(false);
  }
  useOverlayBack(cancelDelete, deleting && !!row);
  const solo = s.page + " " + s.solo;
  const error = failed && <Feedback>{t.saveFailed}</Feedback>;
  if (!group || !row) return <main className={solo}>
    <Heading title={t.person.past} back={() => window.history.length > 1 ? router.back() : router.replace("/")} />
    <p>{t.person.retained}</p>
    {list.render(({ group: g, row: w }) => w ? <button className={s.row}
      onClick={() => { confirm(false); select({ group: g.id, id: w.id }); fail(false); }}>
      <Image unoptimized src={picture(w, g.id)} className={s.pic} width={48} height={48} alt="" />
      <span>{typeName(w.type, g.types, t.types)} · {date(w.date)}</span><ChevronRight aria-hidden />
    </button> : <h2>{g.name} · {g.rows.length.toLocaleString(locale)}</h2>, s.row)}
  </main>;

  const change = (type?: string) => start(async () => {
    fail(false);
    try {
      if (type === row.type) return;
      const key = await updatePast({ group: group.id, id: row.id, type: type ?? null });
      if (!type) {
        const entry = entries.find(item => item.group === group && item.row === row)!;
        list.remove(entry, {
          text: t.person.deletedPast(typeName(row.type, group.types, t.types), date(row.date)),
          undo: async () => {
            await updatePast({ undo: key });
            await refresh();
          },
        });
        confirm(false);
        select(undefined);
      }
      await refresh();
    } catch { fail(true); }
  });

  if (deleting) return <main className={solo}>
    <Heading title={t.person.remove} back={cancelDelete} />
    <p>{t.person.confirm}</p>
    {error}
    <Button disabled={busy} className={s.primary} onClick={() => change()}>{t.person.remove}</Button>
  </main>;
  const options = new Set([...group.types.filter(o => o.shown).map(o => o.id), "otro", row.type]);
  return <main className={s.page}>
    <div className={s.split}>
      <section>
        <Heading title={group.name} back={() => select(undefined)} />
        <p>{date(row.date)}</p>
        {[...options].map(value => <button key={value} className={s.row} disabled={busy}
          aria-pressed={value === row.type} onClick={() => change(value)}>
          {typeName(value, group.types, t.types)}{value === row.type && <Check aria-hidden />}
        </button>)}
        <button className={s.row} disabled={busy} onClick={() => { confirm(true); fail(false); }}>{t.person.remove}</button>
        {error}
      </section>
      <section><Image unoptimized src={picture(row, group.id)} className={s.cover} width={840} height={1100} alt={t.day.mine} /></section>
    </div>
  </main>;
}
