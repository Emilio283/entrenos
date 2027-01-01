"use client";

import Link from "next/link";
import { ChevronDown, Pencil } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { closeForLink } from "@/components/ui/track-back";
import { useGroup } from "@/components/group/context";
import { useDesktop } from "@/components/group/phone-only";
import { useText } from "@/components/language";
import { Faces } from "@/components/ui/faces";
import { Overlay } from "@/components/ui/overlay";
import type { Member } from "@/lib/domain/types";
import s from "./account.module.css";

type Group = { id: string; name: string; faces: Member[]; count: number };

const Settings = createContext<{ open: boolean; show: (value: boolean) => void } | null>(null);

export function ProfileSettings({ children }: { children: ReactNode }) {
  const [open, show] = useState(false);
  return <Settings value={{ open, show }}>{children}</Settings>;
}

export function useProfileSettings() {
  const settings = useContext(Settings);
  if (!settings) throw new Error("Missing ProfileSettings");
  return settings;
}

export function ProfileGroups({ person, groups }: { person: string; groups: Group[] }) {
  const { name, me } = useGroup();
  const { t } = useText();
  const [open, show] = useState(false);
  const settings = useProfileSettings();
  const desktop = useDesktop();
  const mine = person === me.id;
  const title = mine ? t.person.groups : t.person.common;
  return <header className={s.profile}>
    {groups.length > 1 ? <button aria-expanded={open} onClick={e => {
      e.currentTarget.focus();
      show(true);
    }}>{name}<ChevronDown aria-hidden /></button> : <b>{name}</b>}
    {mine && !desktop && <button type="button" onClick={() => settings.show(true)}>{t.person.settings}<Pencil aria-hidden /></button>}
    {open && <GroupMenu title={title} person={person} groups={groups} close={() => show(false)} />}
  </header>;
}

export function GroupMenu({ title, person, groups, close, settings }: {
  title: string; person: string; groups: Group[]; close: () => void; settings?: boolean;
}) {
  const { id } = useGroup();
  const { locale } = useText();
  const desktop = useDesktop();
  return <Overlay title={title} kind="menu" onClose={close}>
      <div className={s.menu}>
        <strong>{title}</strong>
        {groups.map(g => <Link key={g.id} aria-current={g.id === id ? "page" : undefined}
          replace onNavigate={event => {
            if (g.id === id) {
              event.preventDefault();
              close();
            } else closeForLink(close);
          }} href={"/g/" + g.id + (settings && desktop ? "/ajustes" : "/personas/" + person + (settings ? "#settings" : ""))}>
          <Faces people={g.faces} />{g.name}<b>{g.count.toLocaleString(locale)}</b>
        </Link>)}
      </div>
    </Overlay>;
}
