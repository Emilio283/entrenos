"use client";

import { useEffect, useState, type ReactNode } from "react";
import { enterGroup } from "@/app/g/[group]/admin/actions";
import { pending } from "@/lib/domain/groups";
import Link from "next/link";
import { Bell } from "../bell/bell";
import { Logo } from "../logo";
import { Faces } from "../ui/faces";
import { IconButton } from "../ui/icon-button";
import { useText } from "../language";
import { Camera, ChevronDown, GalleryVertical, Grid2X2, RotateCw } from "lucide-react";
import { useGroup } from "./context";
import { Editor } from "../groups/editor";
import { Panel, peopleHref, type GroupMenu } from "../groups/panel";
import styles from "../groups/groups.module.css";

export function useGroupMenu() {
  const { id, me, name } = useGroup();
  const invited = pending(me);
  const [menu, setMenu] = useState<GroupMenu | null>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem("visit:" + me.id + ":" + id, String(Date.now()));
    } catch {}
  }, [id, me.id]);

  useEffect(() => {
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
  }, [attempt, id, invited, name]);

  return { menu, retry: () => { setMenu(undefined); setAttempt(value => value + 1); } };
}

function GroupName() {
  const { name, id } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu();
  const [open, setOpen] = useState<"menu" | "create" | null>(null);
  const close = () => setOpen(null);
  return <>
    <Link href={peopleHref(id)}><strong className={styles.plain}>{name}</strong></Link>
    {menu === null && <IconButton icon={RotateCw} label={t.retry} onClick={retry} />}
    {menu && (menu.creator || menu.groups.length > 1) &&
      <IconButton icon={ChevronDown} label={t.groups.switch} aria-haspopup="dialog" aria-expanded={open !== null}
        onClick={event => { event.currentTarget.focus(); setOpen("menu"); }} />}
    {menu && open === "menu" && <Panel menu={menu} close={close} create={() => setOpen("create")} />}
    {menu && open === "create" && <Editor names={menu.groups.map(item => item.name)} close={close} />}
  </>;
}

export function GroupHeader({ children }: { children?: ReactNode }) {
  const { id, me, members } = useGroup();
  const { t } = useText();
  return <header className={styles.header}>
    <div><GroupName key={me.id + ":" + id} /></div>
    <Link className={styles.members} aria-label={t.groups.people} href={peopleHref(id)}>
      <Faces people={members} />
    </Link>
    {children}
  </header>;
}

export function PhoneHeader({ activity = false }: { activity?: boolean }) {
  const { id, name } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu();
  const root = "/g/" + encodeURIComponent(id);
  const Switch = activity ? Camera : GalleryVertical;
  return <header className={styles.phone}>
    <Link href="/?groups=1" aria-label={name + " · " + t.groups.title}>
      <Logo size={28} />
      <b>{name}</b>
      <ChevronDown size={17} strokeWidth={1.75} aria-hidden />
    </Link>
    {menu === null && <IconButton icon={RotateCw} label={t.retry} onClick={retry} />}
    <Bell />
    <Link href={activity ? root : root + "/hoy"} aria-label={activity ? t.camera.title : t.day.title}>
      <Switch size={22} strokeWidth={1.75} aria-hidden />
    </Link>
    <Link href={root + "/galeria"} aria-label={t.gallery.title}>
      <Grid2X2 size={22} strokeWidth={1.75} aria-hidden />
    </Link>
  </header>;
}
