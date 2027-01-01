"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { enterGroup } from "@/app/g/[group]/admin/actions";
import { pending } from "@/lib/domain/groups";
import Link from "next/link";
import { Faces } from "../ui/faces";
import { IconButton } from "../ui/icon-button";
import { useText } from "../language";
import { ChevronDown, RotateCw } from "lucide-react";
import { useGroup } from "./context";
import s from "./header.module.css";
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
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <Link data-press="" href={peopleHref(id)}><strong className={styles.plain}>{name}</strong></Link>
    {menu === null && <IconButton icon={RotateCw} label={t.retry} onClick={retry} />}
    {menu && (menu.creator || menu.groups.length > 1) &&
      <IconButton ref={trigger} icon={ChevronDown} label={t.groups.switch} aria-haspopup="dialog" aria-expanded={open}
        onClick={event => { event.currentTarget.focus(); setOpen(true); }} />}
    {menu && <Panel phone open={open} anchor={trigger} menu={menu} close={close} />}
  </>;
}

export function GroupHeader({ children }: { children?: ReactNode }) {
  const { id, me, members } = useGroup();
  const { t } = useText();
  return <header className={styles.header + " " + s.camera}>
    <div><GroupName key={me.id + ":" + id} /></div>
    <Link data-press="" className={styles.members} aria-label={t.groups.people} href={peopleHref(id)}>
      <Faces people={members} />
    </Link>
    {children}
  </header>;
}
