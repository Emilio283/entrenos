"use client";

import { useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { album, albumMonths, latestMonth } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import { Grid } from "./grid";
import s from "./gallery.module.css";

type Props = { posts: Post[]; profile?: string; period?: string; onMonth?: (month: string) => void };

export function Album({ posts, profile, period, onMonth }: Props) {
  const { members, today } = useGroup();
  const { t, locale } = useText();
  const [person, choose] = useState(profile ?? "");
  const [local, update] = useState<string>();
  const month = period ?? local ?? latestMonth(posts, today, person);
  const select = onMonth ?? update;
  const months = albumMonths(posts, today);
  const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC",
    year: months[0].slice(0,4) !== months.at(-1)?.slice(0,4) ? "numeric" : undefined });
  const Heading = profile || !period ? "h2" : "h1";
  return <section className={s.album}>
    <div className={s.row}>
      <Heading>{t.gallery.title}</Heading>
      {!profile && <select aria-label={t.gallery.person} value={person} onChange={e => choose(e.target.value)}>
        <option value="">{t.gallery.all}</option>
        {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>}
      <select aria-label={t.gallery.month} value={month} onChange={e => select(e.target.value)}>
        {months.map(date => <option key={date} value={date}>
          {format.format(new Date(date + "-01"))}
        </option>)}
      </select>
    </div>
    <Grid key={month + person} posts={album(posts,month,person)} person={person} profile={!!profile} />
  </section>;
}
