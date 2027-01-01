"use client";

import Link from "next/link";
import { useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { album, albumMonths, latestMonth } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import type { OpenStory } from "@/components/news/viewer";
import { Grid } from "./grid";
import s from "./gallery.module.css";

type Props = { posts: Post[]; profile?: string; open: OpenStory; dashboard?: boolean };

export function Album({ posts, profile, open, dashboard }: Props) {
  const { id, history, members, today } = useGroup();
  const { t, locale } = useText();
  const [person, choose] = useState(profile ?? "");
  const [selected, select] = useState<string>();
  const month = selected ?? latestMonth(posts, today, person);
  const months = albumMonths(posts, today);
  const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC",
    year: months[0].slice(0,4) !== months.at(-1)?.slice(0,4) ? "numeric" : undefined });
  const Heading = profile || dashboard ? "h2" : "h1";
  return <section className={s.album} data-profile={!!profile} data-dashboard={dashboard} data-large={members.length > 4}>
    <div className={s.row}>
      <Heading>{dashboard
        ? <Link href={`/g/${encodeURIComponent(id)}/galeria`}>{t.gallery.title}</Link>
        : t.gallery.title}</Heading>
      {!profile && <select aria-label={t.gallery.person} value={person} onChange={e => choose(e.target.value)}>
        <option value="">{t.gallery.all}</option>
        {history.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>}
      <select aria-label={t.gallery.month} value={month} onChange={e => select(e.target.value)}>
        {dashboard && <option value="">{t.gallery.months}</option>}
        {months.map(date => <option key={date} value={date}>
          {format.format(new Date(date + "-01"))}
        </option>)}
      </select>
    </div>
    <Grid dashboard={dashboard} openStory={open} showMonth={!month} key={month + person} posts={album(posts,month,person)} person={person} profile={!!profile} />
  </section>;
}
