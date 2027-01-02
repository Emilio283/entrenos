"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { album, albumMonths, latestMonth } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import type { OpenStory } from "@/components/news/viewer";
import { setAlbumMonth } from "./back";
import { Grid } from "./grid";
import s from "./gallery.module.css";

type Props = {
  posts: Post[];
  news?: Post[];
  profile?: string;
  trained?: boolean;
  open: OpenStory;
  dashboard?: boolean;
  month?: string;
  months?: string[];
  person?: string;
};

const narrow = "(width < 360px)";

function watchWidth(update: () => void) {
  const media = window.matchMedia(narrow);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function Picker({ label, options, value, choose, multiYear }: {
  multiYear?: boolean;
  label: string; options: [string, string][]; value: string; choose: (value: string) => void;
}) {
  const selected = options.find(([key]) => key === value)?.[1];
  return <label className={s.picker} data-years={multiYear}>
    <span aria-hidden>{selected}</span>
    {multiYear && <span aria-hidden className={s.shortMonth}>{selected?.slice(0, 3)} {value.slice(0, 4)}</span>}
    {multiYear !== undefined && options.slice(0, 12).map(([key, name]) =>
      <span key={key} aria-hidden className={s.measure}>{name}</span>)}
    <ChevronDown aria-hidden size={16} strokeWidth={1.75} />
    <select aria-label={label} value={value} onChange={event => choose(event.target.value)}>
      {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>;
}

export function Album({ posts, news = [], profile, trained, open, dashboard, ...filters }: Props) {
  const { id, history, today } = useGroup();
  const types = useTypes();
  const { t, locale } = useText();
  const query = useSearchParams();
  const months = filters.months ?? albumMonths(posts, today);
  const selected = query.get("month");
  const month = filters.month ?? (selected && months.includes(selected) ? selected : latestMonth(posts, today, profile));
  const person = profile ?? filters.person ?? history.find(m => m.id === query.get("person"))?.id;
  const type = types.filters.find(item => item.id === query.get("type"))?.id;
  const filter = type ? "t" + type : !profile && person ? "p" + person : "";
  const choices: [string, string][] = [["", t.gallery.all]];
  for (const item of types.filters) choices.push(["t" + item.id, types.nameOf(item.id)]);
  if (!profile) for (const m of history) choices.push(["p" + m.id, m.name.trim() || t.groups.pending]);
  const showYear = useSyncExternalStore(watchWidth, () => window.matchMedia(narrow).matches, () => false);
  const multiYear = months[0].slice(0, 4) !== months.at(-1)?.slice(0, 4);
  const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC",
    year: showYear || multiYear ? "numeric" : undefined });
  const dates = months.map<[string, string]>(date => {
    const name = format.format(new Date(date + "-01"));
    return [date, name[0].toLocaleUpperCase(locale) + name.slice(1)];
  });
  function select(date: string, choice: string, at?: string) {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    params.delete("type");
    if (!profile) params.delete("person");
    if (choice) params.set(choice.startsWith("t") ? "type" : "person", choice.slice(1));
    setAlbumMonth(url, date, at);
  }
  const visible = album(posts, "", person, type, types.filterOf);
  const Heading = profile || dashboard ? "h2" : "h1";
  return <section className={s.album} data-profile={!!profile} data-dashboard={dashboard}>
    <Grid emptyProfile={!!profile && !trained && !posts.some(post => post.people.includes(profile))}
      news={news} openStory={open} posts={visible} person={person} profile={!!profile}
      month={month} anchor={query.get("at")} turn={(date, at) => select(date, filter, at)}>
      <Heading>{dashboard
        ? <Link href={`/g/${encodeURIComponent(id)}/galeria`}>{t.gallery.title}</Link>
        : t.gallery.title}</Heading>
      <Picker label={t.gallery.month} multiYear={multiYear} options={dates} value={month} choose={date => select(date, filter)} />
      <Picker label={profile ? t.gallery.type : t.gallery.person} options={choices} value={filter}
        choose={choice => select(month, choice)} />
    </Grid>
  </section>;
}
