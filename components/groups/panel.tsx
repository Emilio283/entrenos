"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { Pencil, Plus, Users } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { Faces } from "../ui/faces";
import { Sheet } from "../ui/sheet";
import { closeForLink } from "../ui/track-back";
import styles from "./groups.module.css";

export function peopleHref(id: string) {
  return "/g/" + encodeURIComponent(id) + "/admin?view=people";
}

export type GroupMenu = {
  groups: { name: string; id: string; admin: boolean; members: Member[] }[];
  creator: boolean;
};

export function Panel({ menu, close, create }: { menu: GroupMenu; close: () => void; create: () => void }) {
  const { t: { groups: t } } = useText();
  const { id } = useGroup();
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = panel.current?.closest("dialog");
    const button = dialog?.previousElementSibling;
    if (!dialog || !button) return;
    const align = () => dialog.style.setProperty("--group-left", button.getBoundingClientRect().left + "px");
    align();
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, []);
  return (
    <Sheet open title={menu.groups.length > 1 ? t.switch : t.group} kind="panel" onClose={close}>
      <div ref={panel} className={styles.menu}>
        {menu.groups.map(group => (
          <div className={styles.line} key={group.id} aria-current={group.id === id ? "true" : undefined}>
            <Link href={"/g/" + group.id} replace onClick={() => closeForLink(close)} className={styles.switchGroup}
              aria-current={group.id === id ? "page" : undefined}>
              <strong>{group.name}</strong>
              <span className={styles.faces}><Faces people={group.members} /></span>
            </Link>
            <Link href={group.admin ? "/g/" + group.id + "/admin" : peopleHref(group.id)}
              replace onClick={() => closeForLink(close)} className={styles.pencil}
              aria-label={group.admin ? t.manageName(group.name) : t.people}>
              {group.admin ? <Pencil aria-hidden /> : <Users aria-hidden />}
            </Link>
          </div>
        ))}
        {menu.creator && <button className={styles.create} onClick={create}><Plus aria-hidden />{t.create}</button>}
      </div>
    </Sheet>
  );
}
