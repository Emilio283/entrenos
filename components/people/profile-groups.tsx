"use client";

import { Button } from "@/components/ui/button";
import { List } from "@/components/ui/list";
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
import profile from "./profile.module.css";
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
  const { me } = useGroup();
  const { t } = useText();
  const [open, show] = useState(false);
  const settings = useProfileSettings();
  const desktop = useDesktop();
  const mine = person === me.id;
  const title = mine ? t.person.groups : t.person.common;
  const label = mine ? t.gallery.mine : t.gallery.groupProfile;
  return <header className={profile.title}>
    {groups.length > 1 ? <Button kind="quiet" aria-expanded={open} onClick={e => {
      e.currentTarget.focus();
      show(true);
    }}>{label}<ChevronDown aria-hidden /></Button> : <span>{label}</span>}
    {mine && !desktop && <Button kind="quiet" onClick={() => settings.show(true)}>{t.person.settings}<Pencil aria-hidden /></Button>}
    {open && <GroupMenu title={title} person={person} groups={groups} close={() => show(false)} />}
  </header>;
}

export function GroupMenu({ title, person, groups, close }: {
  title: string; person: string; groups: Group[]; close: () => void;
}) {
  const { id } = useGroup();
  const { locale } = useText();
  return <Overlay title={title} kind="menu" onClose={close}>
      <div className={s.menu}>
        <strong>{title}</strong>
        <List names={groups.map(g => g.name)} expanded>{groups.map(g => <Link key={g.id} aria-current={g.id === id ? "page" : undefined}
          replace onNavigate={event => {
            if (g.id === id) {
              event.preventDefault();
              close();
            } else closeForLink(close);
          }} href={"/g/" + g.id + "/personas/" + person}>
          <strong>{g.name}</strong><Faces people={g.faces} size={32} /><b>{g.count.toLocaleString(locale)}</b>
        </Link>)}</List>
      </div>
    </Overlay>;
}
