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

type Props = {
  posts: Post[];
  news?: Post[];
  profile?: string;
  open: OpenStory;
  dashboard?: boolean;
  month?: string;
  months?: string[];
  person?: string;
  onFilter?: (month: string, person: string) => void;
};

export function Album({ posts, news = [], profile, open, dashboard, onFilter, ...filters }: Props) {
  const { id, history, members, today } = useGroup();
  const { t, locale } = useText();
  const [local, setLocal] = useState<{ month: string; person: string }>();
  const person = profile ?? filters.person ?? local?.person ?? "";
  const month = filters.month ?? local?.month ?? latestMonth(posts, today, person);
  const months = filters.months ?? albumMonths(posts, today);
  const select = onFilter ?? ((month: string, person: string) => setLocal({ month, person }));
  const format = new Intl.DateTimeFormat(locale.startsWith("es") ? "es" : locale, { month: "long", timeZone: "UTC",
    year: months[0].slice(0,4) !== months.at(-1)?.slice(0,4) ? "numeric" : undefined });
  const monthName = (month: string) => {
    const name = format.format(new Date(month + "-01"));
    return name[0].toLocaleUpperCase(locale) + name.slice(1);
  };
  const Heading = profile || dashboard ? "h2" : "h1";
  return <section className={s.album} data-profile={!!profile} data-dashboard={dashboard} data-large={members.length > 4}>
    <div className={s.row}>
      <Heading>{dashboard
        ? <Link href={`/g/${encodeURIComponent(id)}/galeria`}>{t.gallery.title}</Link>
        : t.gallery.title}</Heading>
      {!profile && <select aria-label={t.gallery.person} value={person} onChange={e => select(month, e.target.value)}>
        <option value="">{t.gallery.all}</option>
        {history.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>}
      <select aria-label={t.gallery.month} value={month} onChange={e => select(e.target.value, person)}>
        {dashboard && <option value="">{t.gallery.months}</option>}
        {months.map(date => <option key={date} value={date}>
          {monthName(date)}
        </option>)}
      </select>
    </div>
    <Grid news={news} dashboard={dashboard} openStory={open} showMonth={!month} key={month + person} posts={album(posts,month,person)} person={person} profile={!!profile} />
  </section>;
}
