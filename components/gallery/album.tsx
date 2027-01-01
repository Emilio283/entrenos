"use client";

import Link from "next/link";
import { useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { album, latestMonth } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import type { OpenStory } from "@/components/news/viewer";
import { Grid } from "./grid";
import s from "./gallery.module.css";

type Props = { posts: Post[]; profile?: string; open: OpenStory; dashboard?: boolean };

export function Album({ posts, profile, open, dashboard }: Props) {
  const { id, members, today } = useGroup();
  const { t, locale } = useText();
  const [person, choose] = useState(profile ?? "");
  const [selected, select] = useState<string>();
  const month = selected ?? latestMonth(posts, today, person);
  const end = new Date(today).getUTCFullYear();
  const months = Array.from({ length: (end - 2026) * 12 + Number(today.slice(5,7)) },
    (_, i) => new Date(Date.UTC(2026,i,1))).reverse();
  const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC",
    year: end > 2026 ? "numeric" : undefined });
  const Heading = profile || dashboard ? "h2" : "h1";
  return <section className={s.album}>
    <div className={s.row}>
      <Heading>{dashboard ? <Link href={`/g/${encodeURIComponent(id)}/galeria`}>{t.gallery.title}</Link> : t.gallery.title}</Heading>
      {!profile && <select aria-label={t.gallery.person} value={person} onChange={e => choose(e.target.value)}>
        <option value="">{t.gallery.all}</option>
        {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>}
      <select aria-label={t.gallery.month} value={month} onChange={e => select(e.target.value)}>
        {dashboard && <option value="">{t.dashboard.months}</option>}
        {months.map(date => <option key={date.getTime()} value={date.toISOString().slice(0,7)}>
          {format.format(date)}
        </option>)}
      </select>
    </div>
    <Grid openStory={open} key={month + person} posts={album(posts,month,person)} person={person} profile={!!profile} showMonth={!month} />
  </section>;
}
