"use client";

import { useEffect, useState, type ReactNode } from "react";
import { enterGroup } from "@/app/g/[group]/admin/actions";
import { pending } from "@/lib/domain/groups";
import Link from "next/link";
import { Bell } from "../bell/bell";
import { Logo } from "../logo";
import { IconButton } from "../ui/icon-button";
import { useText } from "../language";
import { Camera, ChevronDown, GalleryVertical, Grid2X2, RotateCw } from "lucide-react";
import { useGroup } from "./context";
import type { GroupMenu } from "../groups/panel";
import styles from "../groups/groups.module.css";

function useGroupVisit(person: string, group: string) {
  useEffect(() => {
    try {
      localStorage.setItem("visit:" + person + ":" + group, String(Date.now()));
    } catch {}
  }, [person, group]);
}

// Direct links to Activity and Gallery have no group picker to record entry.
export function GroupTitle({ children }: { children: ReactNode }) {
  const { id, me } = useGroup();
  useGroupVisit(me.id, id);
  const invited = pending(me);
  useEffect(() => {
    if (!invited) return;
    const enter = () => { void enterGroup(id).catch(() => {}); };
    enter();
    window.addEventListener("online", enter);
    return () => window.removeEventListener("online", enter);
  }, [id, invited]);
  return <h1>{children}</h1>;
}

export function useGroupMenu() {
  const { id, me, name } = useGroup();
  const invited = pending(me);
  const [menu, setMenu] = useState<GroupMenu | null>();
  const [attempt, setAttempt] = useState(0);

  useGroupVisit(me.id, id);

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

export function PhoneHeader({ activity = false }: { activity?: boolean }) {
  const { id, name } = useGroup();
  const { t } = useText();
  const { menu, retry } = useGroupMenu();
  const root = "/g/" + encodeURIComponent(id);
  const Switch = activity ? Camera : GalleryVertical;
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
