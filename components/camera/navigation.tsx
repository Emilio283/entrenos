import Link from "next/link";
import { GalleryVertical, Grid2X2 } from "lucide-react";
import { Bell } from "@/components/bell/bell";
import { GroupHeader } from "@/components/group/header";
import { useGroup } from "@/components/group/context";
import { Avatar } from "@/components/avatar";
import { useText } from "@/components/language";
import { annualRanking } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import s from "./screen.module.css";

export function Navigation({ posts }: { posts: Post[] }) {
  const { id, me, members, today } = useGroup();
  const { t, locale } = useText();
  const root = "/g/" + encodeURIComponent(id);
  const rows = annualRanking(members, posts, today.slice(0, 4));
  const links = rows.map(({ person, count }) => (
    <Link data-press="" key={person.id} href={root + "/personas/" + encodeURIComponent(person.id)}
      aria-label={[person.name, count.toLocaleString(locale)].join(", ")}>
      <Avatar person={person} size={30}/><b>{count.toLocaleString(locale)}</b>
    </Link>
  ));
  const others = links.filter(link => link.key !== me.id);
  return <>
    <GroupHeader>
      <Bell />
      <Link data-press="" className={s.link} href={root + "/hoy"} aria-label={t.day.title}>
        <GalleryVertical size={22} strokeWidth={1.75} color="var(--secondary-text)" aria-hidden/>
      </Link>
      <Link data-press="" className={s.link} href={root + "/galeria"} aria-label={t.gallery.title}>
        <Grid2X2 size={22} strokeWidth={1.75} color="var(--secondary-text)" aria-hidden/>
      </Link>
    </GroupHeader>
    <nav className={s.row} aria-label={t.standings}>
      {links.find(link => link.key === me.id)}
      {others.length > 4 ? <div>{others}</div> : others}
    </nav>
  </>;
}
