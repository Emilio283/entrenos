"use client";

import { Feedback } from "@/components/ui/feedback";
import Link from "next/link";
import { ChevronRight, LogOut, UserRound } from "lucide-react";
import { useRef } from "react";
import { Avatar } from "@/components/avatar";
import { useText } from "@/components/language";
import { Overlay } from "@/components/ui/overlay";
import { closeForLink } from "@/components/ui/track-back";
import type { Language, Theme } from "@/lib/domain/types";
import { PreferenceRows } from "./preference-rows";
import { usePreferences } from "./use-preferences";
import s from "./account.module.css";

export type Viewer = {
  name: string; email: string; photo: string | null; language: Language | null; theme: Theme | null;
  past: boolean; change: string;
};

export function AccountMenu({ viewer, open, show }: { viewer: Viewer; open: boolean; show: (open: boolean) => void }) {
  const { t } = useText();
  const button = useRef<HTMLButtonElement>(null);
  const close = () => show(false);
  return <>
    <button type="button" ref={button} className={s.me} aria-label={t.gallery.account} aria-haspopup="dialog" aria-expanded={open}
      onClick={() => show(true)}><Avatar person={{ name: viewer.name || viewer.email, photo: viewer.photo }} size={33} loading="lazy" /></button>
    {open && <Overlay title={t.gallery.account} kind="menu" anchor={button} onClose={close}>
      <div className={s.menu}>
        <div className={s.address}>{viewer.name && <b>{viewer.name}</b>}<span>{viewer.email}</span></div>
        <MenuPreferences viewer={viewer} />
        {viewer.past && <Link href="/historial" replace onNavigate={() => closeForLink(close)}>{t.person.past}<ChevronRight aria-hidden /></Link>}
        <a href={viewer.change}><UserRound aria-hidden />{t.person.switch}</a>
        <form action="/api/auth/logout" method="post"><button><LogOut aria-hidden />{t.logout}</button></form>
      </div>
    </Overlay>}
  </>;
}

function MenuPreferences({ viewer }: { viewer: Viewer }) {
  const { t } = useText();
  const { busy, failed, save } = usePreferences();
  return <>
    <PreferenceRows language={viewer.language} theme={viewer.theme} busy={busy} save={save} />
    {failed && <Feedback>{t.saveFailed}</Feedback>}
  </>;
}
