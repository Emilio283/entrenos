"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { useStories } from "@/components/news/viewer";
import { Profile } from "@/components/people/profile";
import { YearSelection } from "@/components/year/selection";
import { Year } from "@/components/year/year";
import { canGoBack } from "./back";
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
  const { id } = useGroup();
  const { t } = useText();
  const router = useRouter();
  const { open, viewer } = useStories(posts);
  return <main className={s.screen}>
    <div className={s.row}>
      <IconButton label={t.back} icon={ArrowLeft} onClick={() => {
        if (canGoBack(window)) router.back();
        else router.replace("/g/" + encodeURIComponent(id));
      }} />
      {member ? heading : <Link href={`/g/${id}/hoy`}>{t.today}</Link>}
    </div>
    {member && year && <Profile member={member} posts={posts} year={year} />}
    {children}
    <Year posts={posts} member={member} year={year} />
    <Album posts={posts} profile={member?.id} open={open} />
    {viewer}
  </main>;
}
