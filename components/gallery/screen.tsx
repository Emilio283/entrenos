"use client";

import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import profile from "../people/profile.module.css";
import { Profile } from "@/components/people/profile";
import { YearPicker } from "@/components/year/selection";
import { useStories } from "@/components/news/viewer";
import header from "../group/header.module.css";
import { GroupHeader } from "@/components/group/header";
import { HeaderVariants } from "@/components/group/phone-only";
import { PeopleLink } from "@/components/group/people-link";
import { Year } from "@/components/year/year";
import { album, albumMonths, latestMonth, workoutYears } from "@/lib/domain/gallery";
import { ProfileQuery } from "./profile-link";
import { albumRoute, canGoBack, setAlbumMonth } from "./back";
import { Album } from "./album";
import type { Post } from "@/lib/domain/posts";
import type { Member } from "@/lib/domain/types";
import s from "./gallery.module.css";

type Props = { posts: Post[]; member?: Member; trained?: boolean; title?: ReactNode; children?: ReactNode };

export function Screen({ posts, member, trained, title, children }: Props) {
  const { id, today, history } = useGroup();
  const query = useSearchParams();
  const months = albumMonths(posts, today);
  const types = useTypes();
  const years = workoutYears(posts, today);
  const type = types.filters.find(item => item.id === query.get("type"))?.id;
  function monthFor(year: string) {
    const annual = album(posts, year);
    return latestMonth(album(annual, "", member?.id, type, types.filterOf), annual[0]?.date ?? today);
  }
  const initial = member ? monthFor(years[0]) : latestMonth(posts, today);
  const route = albumRoute(id, query, months, history, member?.id, initial);
  const year = (route.month ?? initial).slice(0, 4);
  if (!years.includes(year)) years.push(year);
  const heading = <YearPicker year={year} years={years.sort().reverse()}
    select={value => setAlbumMonth(new URL(window.location.href), monthFor(value))} />;
  const { t } = useText();
  const router = useRouter();
  const { news, open, viewer } = useStories(posts);
  return <ProfileQuery value={route.profileQuery}><main className={(member ? profile.page : s.screen) + " " + header.screen} data-profile={!!member}>
    <div className={member ? profile.crumb : s.top + " " + header.top}>
      <IconButton label={t.back} icon={ArrowLeft} onClick={() => {
        if (canGoBack(window)) router.back();
        else router.replace(route.back);
      }} />
      {member ? title : <HeaderVariants wide={<PeopleLink />} phone={<GroupHeader />} />}
    </div>
    <div className={member ? profile.columns : undefined}>
      {member && <Profile member={member} posts={posts} year={year} heading={heading}>{children}</Profile>}
      <Album news={news} posts={posts} profile={member?.id} trained={trained} open={open} months={months} month={route.month} person={route.person} />
      {!member && <Year posts={posts} />}
    </div>
    {!member && <Link data-press="" className={s.today} href={`/g/${encodeURIComponent(id)}/hoy`}>{t.day.title}</Link>}
    {viewer}
  </main></ProfileQuery>;
}
