"use client";

import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { Profile } from "@/components/people/profile";
import { YearSelection } from "@/components/year/selection";
import { useStories } from "@/components/news/viewer";
import header from "../group/header.module.css";
import { GroupTitle } from "@/components/group/header";
import { GroupHome } from "@/components/group/phone-only";
import { PeopleLink } from "@/components/group/people-link";
import { Year } from "@/components/year/year";
import { albumMonths, latestMonth } from "@/lib/domain/gallery";
import { ProfileQuery } from "./profile-link";
import { albumRoute, canGoBack } from "./back";
import { Album } from "./album";
import type { Post } from "@/lib/domain/posts";
import type { Member } from "@/lib/domain/types";
import s from "./gallery.module.css";

type Props = { posts: Post[]; member?: Member; children?: ReactNode };

export function Screen(props: Props) {
  if (!props.member) return <Content {...props} />;
  return <YearSelection posts={props.posts}>
    {(year, heading) => <Content {...props} year={year} heading={heading} />}
  </YearSelection>;
}

function Content({ posts, member, children, year, heading }: Props & { year?: string; heading?: ReactNode }) {
  const { id, today, history } = useGroup();
  const query = useSearchParams();
  const months = albumMonths(posts, today);
  const route = albumRoute(id, query, months, history, member?.id, latestMonth(posts, today, member?.id));
  const { t } = useText();
  const router = useRouter();
  const { news, open, viewer } = useStories(posts);
  return <ProfileQuery value={route.profileQuery}><main className={s.screen + " " + header.screen} data-profile={!!member}>
    <div className={s.top + " " + header.top}>
      <IconButton label={t.back} icon={ArrowLeft} onClick={() => {
        if (canGoBack(window)) router.back();
        else router.replace(route.back);
      }} />
      {member ? heading : <GroupHome wide={<PeopleLink />} phone={<GroupTitle>{t.gallery.title}</GroupTitle>} />}
    </div>
    {member && year && <Profile member={member} posts={posts} year={year}>{children}</Profile>}
    <div className={s.columns}>
      <Album news={news} posts={posts} profile={member?.id} open={open} months={months} month={route.month} person={route.person}
        onFilter={(month, person) => {
          const next = new URLSearchParams(member ? route.profileQuery : "");
          next.set("month", month);
          if (!member && person) next.set("person", person);
          window.history.replaceState(null, "", "?" + next);
        }} />
      <Year posts={posts} member={member} year={year} />
    </div>
    {!member && <Link data-press="" className={s.today} href={`/g/${encodeURIComponent(id)}/hoy`}>{t.day.title}</Link>}
    {viewer}
  </main></ProfileQuery>;
}
