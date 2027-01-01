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
  const large = members.length > 4;
  const row = ranking(members, posts.filter(p => p.date.startsWith(year))).find(r => r.person.id === member.id);
  const score = { value: row?.count ?? 0, tiles: true };
  return <>
    {members.length > 1 && <nav className={s.friends} data-large={large}>
      {members.filter(m => m.id !== member.id).map(m =>
        <Link key={m.id} href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(m.id)}`} replace>
          <Avatar person={m} size={large ? 36 : 32} /><span>{m.name}</span>
        </Link>)}
    </nav>}
    <div className={s.bio} data-large={large}>
      <div>
        {member.id === me.id ? <ChangePhoto /> : <Avatar person={member} size={large ? 44 : 48} />}
        <h1>{member.name}</h1>
        {row && row.count > 0 && <small>{t.gallery.place(row.place.toLocaleString(locale), members.length.toLocaleString(locale))}</small>}
      </div>
      <FlipNumber {...score} />
    </div>
  </>;
}
