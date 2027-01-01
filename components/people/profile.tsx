"use client";

import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ChangePhoto } from "./change-photo";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { FlipNumber } from "@/components/ui/flip-number";
import { ranking } from "@/lib/domain/workouts";
import type { Post } from "@/lib/domain/posts";
import type { Member } from "@/lib/domain/types";
import s from "../gallery/gallery.module.css";

export function Profile({ member, posts, year }: { member: Member; posts: Post[]; year: string }) {
  const { id, members, me } = useGroup();
  const { t, locale } = useText();
  const row = ranking(members, posts.filter(p => p.date.startsWith(year))).find(r => r.person.id === member.id);
  return <>
    <nav className={s.friends}>
      {members.filter(m => m.id !== member.id).map(m =>
        <Link key={m.id} href={`/g/${id}/personas/${m.id}`} replace>
          <Avatar person={m} size={36} /><span>{m.name}</span>
        </Link>)}
    </nav>
    <div className={s.bio}>
      <div>
        {member.id === me.id ? <ChangePhoto /> : <Avatar person={member} size={80} />}
        <h1>{member.name}</h1>
        {row && row.count > 0 && <small>{t.gallery.place(row.place.toLocaleString(locale), members.length.toLocaleString(locale))}</small>}
      </div>
      <FlipNumber value={row?.count ?? 0} />
    </div>
  </>;
}
