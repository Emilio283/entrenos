"use client";

import { useFailedImages } from "@/components/image-retry";
import { Feedback } from "@/components/ui/feedback";
import Image from "next/image";
import { Check, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { restoreFocus } from "@/components/ui/close-dialog";
import { useOverlayBack } from "@/components/ui/track-back";
import { useSaveTask } from "@/components/ui/use-save-task";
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

export function Past({ groups: source }: { groups: Groups }) {
  const { t, locale } = useText();
  const { busy, start, refresh } = useSaveTask();
  const images = useFailedImages();
  const router = useRouter();
  const [failed, fail] = useState(false);
  const [selection, select] = useState<{ group: string; id: string; listScroll: ScrollToOptions }>();
  const [saved, setSaved] = useState<{ source: Groups; groups: Groups }>();
  const groups = saved?.source === source ? saved.groups : source;
  const entries: { group: Groups[number]; row?: Row }[] = groups.flatMap(group =>
    [{ group }, ...group.rows.map(row => ({ group, row }))]);
  const keyOf = (group: string, id = "") => group + ":" + id;
  const list = useGone(entries, entry => keyOf(entry.group.id, entry.row?.id));
  const [deleting, confirm] = useState(false);
  const group = groups.find(g => g.id === selection?.group);
  const row = group?.rows.find(w => w.id === selection?.id);
  const date = (value: string) => historyDate(value, locale);
  function picture(workout: Row, groupId: string, large = false) {
    const src = workout.photo ? "/historial/foto/" + encodeURIComponent(workout.photo) : typePicture(workout.type, [], groupId);
    if (images.failed(src)) return large
      ? <div className={s.cover}><Feedback className={s.photoError}>{t.post.loadFailed}</Feedback></div>
      : <span className={s.pic} aria-hidden />;
    return <Image unoptimized src={src} className={large ? s.cover : s.pic} width={large ? 840 : 48}
      height={large ? 1100 : 48} alt={large ? t.day.mine : ""} onError={event => images.fail(src, event.currentTarget)} />;
  }
  function cancelDelete() {
    confirm(false);
    fail(false);
  }
  const panel = useRef<HTMLElement>(null);
  const origin = useRef<{ key: string; index: number }>(null);
  if (selection && !row) select(undefined);
  useLayoutEffect(() => {
    if (group && row) {
      const key = keyOf(group.id, row.id);
      if (origin.current?.key === key) return;
      const visible = entries.filter(entry => entry.row && !list.has(entry));
      origin.current = { key, index: visible.findIndex(e => e.group === group && e.row === row) };
    } else if (origin.current && panel.current) {
      const { key, index } = origin.current;
      origin.current = null;
      const buttons = Array.from(panel.current.querySelectorAll<HTMLButtonElement>("[data-workout]"));
      restoreFocus(buttons.find(button => button.dataset.workout === key) ??
        buttons[Math.min(index, buttons.length - 1)] ?? panel.current.querySelector<HTMLButtonElement>("[data-editor-back]"));
    }
  });
  const listScroll = selection?.listScroll;
  useOverlayBack(() => select(undefined), !!row, listScroll);
  useLayoutEffect(() => {
    if (listScroll) window.scrollTo({ top: 0, behavior: "instant" });
  }, [listScroll]);
  function backToList() {
    // A type refresh can erase the overlay marker, but its history entry is still there.
    window.history.back();
  }
  useOverlayBack(cancelDelete, deleting && !!row);
  const solo = s.page + " " + s.solo;
  const error = failed && <Feedback>{t.saveFailed}</Feedback>;
  if (!group || !row) return <main ref={panel} className={solo}>
    <Heading title={t.person.past} back={() => window.history.length > 1 ? router.back() : router.replace("/")} />
    <p>{t.person.retained}</p>
    {error}
    {list.render(({ group: g, row: w }) => w ? <button className={s.row} data-workout={keyOf(g.id, w.id)}
      onClick={() => {
        confirm(false);
        const position: ScrollToOptions = { top: window.scrollY, behavior: "instant" };
        select(current => ({ group: g.id, id: w.id, listScroll: current?.listScroll ?? position }));
        fail(false);
      }}>
      {picture(w, g.id)}
      <span>{typeName(w.type, g.types, t.types)} · {date(w.date)}</span><ChevronRight aria-hidden />
    </button> : <h2>{g.name} · {g.rows.length.toLocaleString(locale)}</h2>, s.row)}
  </main>;

  const change = (type?: string) => start(async () => {
    fail(false);
    try {
      if (type === row.type) return;
      const { key, id } = await updatePast({ group: group.id, id: row.id, type: type ?? null });
      if (type && id) {
        setSaved({ source, groups: groups.map(g => ({ ...g, rows: g.rows.map(w =>
          w.id === row.id ? { ...w, id, type } : w) })) });
        select(current => current?.group === group.id && current.id === row.id ? { ...current, id } : current);
      } else if (!type) {
        const entry = entries.find(item => item.group === group && item.row === row)!;
        list.remove(entry, {
          text: t.person.deletedPast(typeName(row.type, group.types, t.types), date(row.date)),
          undo: async () => {
            await updatePast({ undo: key });
            await refresh();
          },
        });
        confirm(false);
        select(current => current === selection ? undefined : current);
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
        <Heading title={group.name} back={backToList} />
        <p>{date(row.date)}</p>
        {[...options].map(value => <button key={value} className={s.row} aria-disabled={busy}
          aria-pressed={value === row.type} onClick={() => { if (!busy) change(value); }}>
          {typeName(value, group.types, t.types)}{value === row.type && <Check aria-hidden />}
        </button>)}
        <button className={s.row} disabled={busy} onClick={() => { confirm(true); fail(false); }}>{t.person.remove}</button>
        {error}
      </section>
      <section>{picture(row, group.id, true)}</section>
    </div>
  </main>;
}
