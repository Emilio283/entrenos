"use client";

import { ProfileLink } from "@/components/gallery/profile-link";
import { ChangePhoto } from "./change-photo";
import { Avatar } from "@/components/avatar";
import type { ReactNode } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { FlipNumber } from "@/components/ui/flip-number";
import { annualRanking } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import type { Member } from "@/lib/domain/types";
import s from "../gallery/gallery.module.css";

export function Profile({ member, posts, year, children }: { children?: ReactNode; member: Member; posts: Post[]; year: string }) {
  const { members, me } = useGroup();
  const { t, locale } = useText();
  const large = members.length > 4;
  const row = annualRanking(members, posts, year).find(r => r.person.id === member.id);
  const score = { value: row?.count ?? 0, tiles: true };
  return <>
    {members.length > 1 && <nav className={s.friends} data-large={large}>
      {members.filter(m => m.id !== member.id).map(m =>
        <ProfileLink key={m.id} person={m.id} replace>
          <Avatar person={m} size={large ? 36 : 32} /><span>{m.name}</span>
        </ProfileLink>)}
    </nav>}
    <div className={s.bio} data-large={large}>
      <div>
        {member.id === me.id ? children ?? <ChangePhoto /> : <Avatar person={member} size={large ? 44 : 48} />}
        <h1>{member.name}</h1>
        {row && row.count > 0 && <small>{t.gallery.place(row.place.toLocaleString(locale), members.length.toLocaleString(locale))}</small>}
      </div>
      <FlipNumber {...score} />
    </div>
  </>;
}
