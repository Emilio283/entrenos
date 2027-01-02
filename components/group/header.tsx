"use client";

import { useEffect, useRef, useState } from "react";
import { enterGroup } from "@/app/g/[group]/admin/actions";
import { pending } from "@/lib/domain/groups";
import Link from "next/link";
import { Bell } from "../bell/bell";
import { Logo } from "../logo";
import { IconButton } from "../ui/icon-button";
import { useText } from "../language";
import { Camera, ChevronDown, GalleryVertical, Grid2X2, RotateCw } from "lucide-react";
import { isDesktop } from "./phone-only";
import { useGroup } from "./context";
import { Panel, peopleHref, type GroupMenu } from "../groups/panel";
import styles from "../groups/groups.module.css";

function useGroupVisit(person: string, group: string, phoneOnly: boolean) {
  useEffect(() => {
    if (phoneOnly && isDesktop()) return;
    try {
      localStorage.setItem("visit:" + person + ":" + group, String(Date.now()));
    } catch {}
  }, [person, group, phoneOnly]);
}

export function useGroupMenu(phoneOnly = false) {
  const { id, me, name } = useGroup();
  const invited = pending(me);
  const [menu, setMenu] = useState<GroupMenu | null>();
  const [attempt, setAttempt] = useState(0);

  useGroupVisit(me.id, id, phoneOnly);

  useEffect(() => {
    if (phoneOnly && isDesktop()) return;
    const controller = new AbortController();
    async function load() {
      if (invited && await enterGroup(id)) throw new Error();
      const response = await fetch("/api/groups", { signal: controller.signal });
      if (!response.ok) throw new Error();
      const data: GroupMenu = await response.json();
      if (!controller.signal.aborted) setMenu(data);
    }
    const refresh = () => load().catch(() => {
      if (!controller.signal.aborted) setMenu(null);
    });
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("online", refresh);
    };
  }, [attempt, id, invited, name, phoneOnly]);

  return { menu, retry: () => { setMenu(undefined); setAttempt(value => value + 1); } };
}

function GroupName() {
  const { name, id } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu(true);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return <>
    <Link data-press="" href={peopleHref(id)}><strong className={styles.plain}>{name}</strong></Link>
    {menu === null && <IconButton icon={RotateCw} label={t.retry} onClick={retry} />}
    {menu && (menu.creation !== "none" || menu.groups.length > 1) &&
      <IconButton ref={trigger} icon={ChevronDown} label={t.groups.switch} aria-haspopup="dialog" aria-expanded={open}
        onClick={event => { event.currentTarget.focus(); setOpen(true); }} />}
    {menu && <Panel open={open} anchor={trigger} menu={menu} close={() => setOpen(false)} />}
  </>;
}

// On the phone this is the way to a group's people and its management.
export function GroupHeader() {
  const { id, me } = useGroup();
  return <header className={styles.header}><div><GroupName key={me.id + ":" + id} /></div></header>;
}

export function PhoneHeader({ activity = false }: { activity?: boolean }) {
  const { id, name } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu(true);
  const root = "/g/" + encodeURIComponent(id);
  const Switch = activity ? Camera : GalleryVertical;
  // Back in the middle of the slide, or reduced motion: no animation end clears the mark.
  useEffect(() => { delete document.documentElement.dataset.toGroups; }, []);
  return <header className={styles.phone}>
    <Link data-press="" href="/?groups=1" aria-label={name + " · " + t.groups.title}
      onNavigate={() => { document.documentElement.dataset.toGroups = ""; }}>
      <Logo size={28} />
      <b>{name}</b>
      <ChevronDown size={17} strokeWidth={1.75} aria-hidden />
    </Link>
    {menu === null && <IconButton icon={RotateCw} label={t.retry} onClick={retry} />}
    <Bell />
    <Link data-press="" href={activity ? root : root + "/hoy"} aria-label={activity ? t.camera.title : t.day.title}>
      <Switch size={22} strokeWidth={1.75} aria-hidden />
    </Link>
    <Link data-press="" href={root + "/galeria"} aria-label={t.gallery.title}>
      <Grid2X2 size={22} strokeWidth={1.75} aria-hidden />
    </Link>
  </header>;
}
