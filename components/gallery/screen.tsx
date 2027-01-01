"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { Profile } from "@/components/people/profile";
import { Year } from "@/components/year/year";
import { Album } from "./album";
import type { Post } from "@/lib/domain/posts";
import type { Member } from "@/lib/domain/types";
import s from "./gallery.module.css";

type Props = { posts: Post[]; member?: Member; children?: ReactNode };

export function Screen({ posts, member, children }: Props) {
  const { id, today } = useGroup();
  const { t } = useText();
  const router = useRouter();
  const [month, select] = useState(today.slice(0,7));
  const year = month.slice(0,4);
  return <main className={s.screen}>
    <div className={s.row}>
      <IconButton label={t.back} icon={ArrowLeft} onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push("/g/" + id);
      }} />
      {member ? year : <Link href={`/g/${id}/hoy`}>{t.today}</Link>}
    </div>
    {member && <Profile member={member} posts={posts} year={year} />}
    <div className={s.columns}>
      <Album posts={posts} profile={member?.id} period={month} onMonth={select} />
      <Year posts={posts} member={member} year={year} />
    </div>
    {children}
  </main>;
}
