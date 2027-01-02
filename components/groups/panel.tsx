"use client";

import { List } from "@/components/ui/list";
import type { RefObject } from "react";
import Link from "next/link";
import { Pencil, Users } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { Faces } from "../ui/faces";
import { Sheet } from "../ui/sheet";
import type { Creation } from "@/lib/access";
import { NewGroupLink } from "./wizard";
import s from "./panel.module.css";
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

export function Panel({ menu, close, open = true, anchor }: {
  menu: GroupMenu; close: () => void; open?: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
}) {
  const { t: { groups: t } } = useText();
  const { id } = useGroup();
  const title = menu.groups.length > 1 ? t.switch : t.group;
  return (
    <div className={s.host}>
      <Sheet open={open} anchor={anchor} title={title} kind="panel" onClose={close}>
        <div className={styles.menu}>
          <List names={menu.groups.map(g => g.name)} expanded>{menu.groups.map(group => (
            <div className={styles.line} key={group.id} aria-current={group.id === id ? "true" : undefined}>
              <Link data-press="" href={"/g/" + encodeURIComponent(group.id)} replace onNavigate={event => {
                if (group.id === id && location.pathname === "/g/" + encodeURIComponent(id)) {
                  event.preventDefault();
                  close();
                } else closeForLink(close);
              }} className={styles.switchGroup}
                aria-current={group.id === id ? "page" : undefined}>
                <span>{group.name}</span>
                <span className={styles.faces}><Faces people={group.members} /></span>
              </Link>
              <Link data-press="" href={group.admin ? "/g/" + encodeURIComponent(group.id) + "/admin" : peopleHref(group.id)}
                replace onNavigate={() => closeForLink(close)} className={styles.pencil}
                aria-label={group.admin ? t.manageName(group.name) : t.people}>
                {group.admin ? <Pencil aria-hidden /> : <Users aria-hidden />}
              </Link>
            </div>
          ))}</List>
          <NewGroupLink creation={menu.creation} className={styles.create} href={"/g/" + encodeURIComponent(id) + "/nuevo"} close={close} />
        </div>
      </Sheet>
    </div>
  );
}
