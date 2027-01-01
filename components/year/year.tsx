"use client";

import { useRef, useState, type ReactNode } from "react";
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
import { YearSelection } from "./selection";
import s from "../gallery/gallery.module.css";

type Props = { posts: Post[]; member?: Member; year?: string; compact?: boolean };

export function Year(props: Props) {
  if (props.year) return <Results {...props} period={props.year} />;
  return <YearSelection posts={props.posts}>
    {(period, heading) => <Results {...props} period={period} heading={heading} />}
  </YearSelection>;
}

function Results({ posts, member, period, heading, compact }: Props & { period: string; heading?: ReactNode }) {
  const { history, me, id } = useGroup();
  const { t, locale } = useText();
  const [type, choose] = useState<WorkoutType>();
  const [expanded, expand] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const types = useTypes();
  const { rows, totals } = standings(member ? [member] : history, posts, period, types, type);
  const maximum = Math.max(1, ...rows.map(row => row.count));
  const preview = compact ? leaders(rows, me.id) : rows;
  const canExpand = preview.length < rows.length;
  const visible = expanded ? rows : preview;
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

  if (member && !totals[0]?.count) return null;
  if (member) return <section>
    <h2>{t.byType}</h2>
    {totals.filter(row => row.count > 0).map(({type,count}) => <div key={type} className={s.stat}>
      <div className={s.row}>{label(type)}<b>{count.toLocaleString(locale)}</b></div>
      <i style={{width: count * 100 / (totals[0].count || 1) + "%"}} />
    </div>)}
  </section>;

  return <section className={s.year} data-expanded={canExpand && expanded}>
    <div className={s.row}><h2>{t.gallery.year}</h2>{heading ?? <small>{period}</small>}</div>
    <div className={s.race}>
      <div className={s.options}>
        {options.map(option => <button key={option.type ?? ""} aria-pressed={option.type === type}
          onClick={() => reorder(option.type)}>
          {label(option.type)} <b>{option.count.toLocaleString(locale)}</b>
        </button>)}
      </div>
      <div>
        <ol ref={list} aria-label={label(type)}>
          {visible.map(({person,count,place}) => {
            const content = <>
              <Avatar person={person} size={30} />
              <span>{person.name}</span>
              <div><i style={{width: count * 100 / maximum + "%"}} /></div>
              <FlipNumber value={count} />
            </>;
            return <li key={person.id} value={count ? place : undefined}>
              {person.left ? <div className={s.former}>{content}</div> :
                <Link href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}
                  className={me.id === person.id ? s.self : undefined}>{content}</Link>}
            </li>;
          })}
        </ol>
        {canExpand && (
          <Button kind="quiet" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            {expanded ? t.dashboard.collapse : t.dashboard.expand}
          </Button>
        )}
      </div>
    </div>
  </section>;
}
