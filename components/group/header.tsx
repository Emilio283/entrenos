"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useGroup } from "./context";
import { Editor } from "../groups/editor";
import { Panel, type GroupMenu } from "../groups/panel";
import styles from "../groups/groups.module.css";

function GroupName() {
  const { name, id, me } = useGroup();
  const [menu, setMenu] = useState<GroupMenu>();
  const [open, setOpen] = useState<"menu" | "create" | null>(null);
  const close = () => setOpen(null);

  useEffect(() => {
    try {
      localStorage.setItem("visit:" + me.id + ":" + id, String(Date.now()));
    } catch {}
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/groups", { signal: controller.signal });
      if (!response.ok) return;
      const data: GroupMenu = await response.json();
      if (!controller.signal.aborted) setMenu(data);
    }
    const refresh = () => load().catch(() => {});
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("online", refresh);
    };
  }, [id, me.id]);

  if (!menu || (!menu.creator && menu.groups.length === 1 && !menu.groups[0].admin)) {
    return <strong className={styles.plain}>{name}</strong>;
  }
  return <>
    <button className={styles.trigger} aria-haspopup="dialog" aria-expanded={open !== null}
      onClick={() => setOpen("menu")}>
      <strong>{name}</strong><ChevronDown aria-hidden />
    </button>
    {open === "menu" && <Panel menu={menu} close={close} create={() => setOpen("create")} />}
    {open === "create" && <Editor close={close} />}
  </>;
}

export function GroupHeader({ children }: { children?: ReactNode }) {
  const { id, me } = useGroup();
  return <header className={styles.header}>
    <div><GroupName key={me.id + ":" + id} /></div>
    {children}
  </header>;
}
