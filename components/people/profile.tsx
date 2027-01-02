"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useDesktop } from "@/components/group/phone-only";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { FlipNumber } from "@/components/ui/flip-number";
import { Sheet } from "@/components/ui/sheet";
import { annualRanking, standings } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import type { Member } from "@/lib/domain/types";
import { ChangePhoto } from "./change-photo";
import s from "./profile.module.css";

function Name({ name }: { name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    function fit() {
      node.style.fontSize = "";
      node.style.lineHeight = "";
      let size = parseFloat(getComputedStyle(node).fontSize);
      while (node.scrollHeight > node.clientHeight + 1 && size > 13) {
        node.style.fontSize = --size + "px";
        node.style.lineHeight = Math.floor(size * 1.15) + "px";
      }
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [name]);
  return <h1 ref={ref}>{name}</h1>;
}

type Props = { children?: ReactNode; member: Member; posts: Post[]; year: string; heading?: ReactNode };

export function Profile({ member, posts, year, heading, children }: Props) {
  const { members, me } = useGroup();
  const { t, locale } = useText();
  const types = useTypes();
  const limit = useDesktop() ? 5 : 2;
  const [open, show] = useState(false);
  const [query, search] = useState("");
  const mine = member.id === me.id;
  const row = annualRanking(members, posts, year).find(r => r.person.id === member.id);
  const total = row?.count ?? 0;
  const rows = standings([member], posts, year, types).totals.filter(item => item.count)
    .map(item => ({ ...item, name: types.nameOf(item.type) }));
  const results = rows.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <aside className={s.card}>
    <div className={s.person}>
      <div className={s.face} data-mine={mine}>
        {mine ? children ?? <ChangePhoto /> : <Avatar person={member} size={60} />}
      </div>
      <div>
        <Name name={member.name} />
        <small>{row?.count ? t.gallery.place(row.place.toLocaleString(locale), members.length.toLocaleString(locale)) : t.gallery.unranked}</small>
      </div>
    </div>
    <div className={s.total}>
      <FlipNumber value={total} tiles />
      <div>{t.gallery.workouts(total)}<small>{t.gallery.inYear} {heading ?? year}</small></div>
    </div>
    <div className={s.head}>
      <h2>{t.byType}</h2>
      {rows.length > limit && <Button kind="quiet" onClick={() => { search(""); show(true); }}>{t.gallery.viewAll}</Button>}
    </div>
    <div className={s.types}>
      {!rows.length && <Empty className={s.inactive}>{t.gallery.inactive}</Empty>}
      {rows.slice(0, limit).map(({ type, name, count }) => <div key={type}>
        <div className={s.line}><span title={name}>{name}</span><b>{count.toLocaleString(locale)}</b></div>
        <div className={s.track}><div style={{ width: count / total * 100 + "%" }} /></div>
      </div>)}
    </div>
    <Sheet open={open} title={t.byType} kind="panel" onClose={() => show(false)}>
      <div className={s.all}>
        <h2>{t.byType}</h2>
        {rows.length >= 30 && <input className={field.field} type="search" autoFocus aria-label={t.gallery.search} placeholder={t.gallery.search}
          value={query} onChange={event => search(event.target.value)} />}
        <div>
          {results.map(({ type, name, count }) => <div key={type} className={s.line}>{name}<b>{count.toLocaleString(locale)}</b></div>)}
          {!results.length && <Empty>{t.gallery.noResults}</Empty>}
        </div>
      </div>
    </Sheet>
  </aside>;
}
