"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { Pencil, Users } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { Faces } from "../ui/faces";
import { Sheet } from "../ui/sheet";
import type { Creation } from "@/lib/access";
import { NewGroupLink } from "./wizard";
import { closeForLink } from "../ui/track-back";
import styles from "./groups.module.css";

export function peopleHref(id: string) {
  return "/g/" + encodeURIComponent(id) + "/admin?view=people";
}

export function groupPath(id: string, member: boolean, action?: "edit" | "add", person = "1") {
  const query = new URLSearchParams(action && { [action]: person });
  if (!member) return "/?" + new URLSearchParams([["manage", id], ...query]);
  const root = "/g/" + encodeURIComponent(id);
  return action === "add" ? root + "/agregar" : action ? root + "/admin?" + query : root;
}

export type GroupMenu = {
  groups: { name: string; id: string; photo: string | null; admin: boolean; members: Member[] }[];
  creation: Creation;
};

export function Panel({ menu, close }: { menu: GroupMenu; close: () => void }) {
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
              <span>{group.name}</span>
              <span className={styles.faces}><Faces people={group.members} /></span>
            </Link>
            <Link href={group.admin ? "/g/" + group.id + "/admin" : peopleHref(group.id)}
              replace onClick={() => closeForLink(close)} className={styles.pencil}
              aria-label={group.admin ? t.manageName(group.name) : t.people}>
              {group.admin ? <Pencil aria-hidden /> : <Users aria-hidden />}
            </Link>
          </div>
        ))}
        <NewGroupLink creation={menu.creation} className={styles.create} href={"/g/" + encodeURIComponent(id) + "/nuevo"} close={close} />
      </div>
    </Sheet>
  );
}
