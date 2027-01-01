"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { FlipNumber } from "@/components/ui/flip-number";
import { leaders, standings } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import type { Member, WorkoutType } from "@/lib/domain/types";
import s from "../gallery/gallery.module.css";

type Props = { posts: Post[]; member?: Member; year?: string; compact?: boolean };

export function Year({ posts, member, year, compact }: Props) {
  const { members, me, id, today } = useGroup();
  const { t, locale } = useText();
  const [type, choose] = useState<WorkoutType>();
  const [expanded, expand] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const types = useTypes();
  const period = year ?? today.slice(0,4);
  const { rows, totals } = standings(member ? [member] : members, posts, period, types, type);
  const visible = compact && !expanded ? leaders(rows, me.id) : rows;
  const options = [{ type: undefined, count: totals.reduce((n,v) => n + v.count,0) }, ...totals];
  const label = (key?: WorkoutType) => key ? types.nameOf(key) : t.gallery.all;

  function reorder(next?: WorkoutType) {
    choose(next);
    if (!list.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const items = Array.from(list.current.children);
    const tops = items.map(el => el.getBoundingClientRect().top);
    requestAnimationFrame(() => items.forEach((el,i) => {
      if (!el.isConnected) return;
      const delta = tops[i] - el.getBoundingClientRect().top;
      el.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }], 240);
    }));
  }

  if (member) return <section>
    <h2>{t.byType}</h2>
    {totals.map(({type,count}) => <div key={type} className={s.stat}>
      <div className={s.row}>{label(type)}<b>{count.toLocaleString(locale)}</b></div>
      <i style={{width: count * 100 / (totals[0].count || 1) + "%"}} />
    </div>)}
  </section>;

  return <section className={s.year} data-expanded={expanded}>
    {compact ? <h2>{period}</h2> : <div className={s.row}><h2>{t.gallery.year}</h2><small>{period}</small></div>}
    <div className={s.race}>
      <div className={s.options}>
        {options.map(option => <button key={option.type ?? ""} aria-pressed={option.type === type}
          onClick={() => reorder(option.type)}>
          {label(option.type)} <b>{option.count.toLocaleString(locale)}</b>
        </button>)}
      </div>
      <div>
        <ol ref={list} aria-label={label(type)}>
          {visible.map(({person,count,place}) => <li key={person.id} value={place}>
            <Link href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`} className={me.id === person.id ? s.self : undefined}>
              <Avatar person={person} size={30} />
              <span>{person.name}</span>
              <div><i style={{width: count * 100 / (rows[0].count || 1) + "%"}} /></div>
              <FlipNumber value={count} />
            </Link>
          </li>)}
        </ol>
        {compact && rows.length > 5 && (
          <Button kind="quiet" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            {expanded ? t.dashboard.collapse : t.dashboard.expand}
          </Button>
        )}
      </div>
    </div>
  </section>;
}
