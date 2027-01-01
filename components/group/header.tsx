"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useGroup } from "./context";
import { Panel } from "../groups/panel";
import styles from "../groups/groups.module.css";

export function GroupHeader({ children }: { children?: ReactNode }) {
  const { name, id, me } = useGroup();
  useEffect(() => {
    try {
      localStorage.setItem("visit:" + me.id + ":" + id, String(Date.now()));
    } catch {}
  }, [id, me.id]);
  const [open, setOpen] = useState(false);
  return <header className={styles.header}>
    <div>
      <button className={styles.trigger} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <strong>{name}</strong><ChevronDown aria-hidden />
      </button>
      {open && <Panel close={() => setOpen(false)} />}
    </div>
    {children}
  </header>;
}
