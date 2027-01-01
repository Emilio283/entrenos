"use client";

import Link from "next/link";
import { ChevronDown, Pencil } from "lucide-react";
import { useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Faces } from "@/components/ui/faces";
import { Overlay } from "@/components/ui/overlay";
import type { Member } from "@/lib/domain/types";
import s from "./account.module.css";

type Group = { id: string; name: string; faces: Member[]; count: number };

export function ProfileGroups({ person, groups }: { person: string; groups: Group[] }) {
  const { name, me } = useGroup();
  const { t } = useText();
  const [open, show] = useState(false);
  const mine = person === me.id;
  const title = mine ? t.person.groups : t.person.common;
  return <header className={s.profile}>
    {groups.length > 1 ? <button aria-expanded={open} onClick={e => {
      e.currentTarget.focus();
      show(true);
    }}>{name}<ChevronDown aria-hidden /></button> : <b>{name}</b>}
    {mine && <a href="#settings">{t.person.settings}<Pencil aria-hidden /></a>}
    {open && <GroupMenu title={title} person={person} groups={groups} close={() => show(false)} />}
  </header>;
}

export function GroupMenu({ title, person, groups, close, settings }: {
  title: string; person: string; groups: Group[]; close: () => void; settings?: boolean;
}) {
  const { id } = useGroup();
  const { locale } = useText();
  return <Overlay title={title} kind="menu" onClose={close}>
      <div className={s.menu}>
        <strong>{title}</strong>
        {groups.map(g => <Link key={g.id} aria-current={g.id === id ? "page" : undefined}
          onClick={close} href={"/g/" + g.id + "/personas/" + person + (settings ? "#settings" : "")}>
          <Faces people={g.faces} />{g.name}<b>{g.count.toLocaleString(locale)}</b>
        </Link>)}
      </div>
    </Overlay>;
}
