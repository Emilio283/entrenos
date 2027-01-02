"use client";

import type { RefObject } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Users } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { Faces } from "../ui/faces";
import { Sheet } from "../ui/sheet";
import type { Creation } from "@/lib/access";
import { NewGroupLink } from "./wizard";
import { Avatar } from "../avatar";
import { IconButton } from "../ui/icon-button";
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

export function Panel({ menu, close, phone = false, open = true, anchor }: {
  menu: GroupMenu; close: () => void; phone?: boolean; open?: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
}) {
  const { t: copy } = useText();
  const t = copy.groups;
  const { id } = useGroup();
  const title = phone ? copy.post.groups : menu.groups.length > 1 ? t.switch : t.group;
  return (
    <div className={s.host}>
      <Sheet open={open} anchor={anchor} title={title} kind={phone ? "full" : "panel"}
        onClose={close}>
        <div className={phone ? s.groups : styles.menu}>
          {phone && <header>
            <IconButton icon={ArrowLeft} label={copy.back} onClick={close} />
            <h1>{title}</h1>
          </header>}
          {menu.groups.map(group => (
            <div className={phone ? undefined : styles.line} key={group.id} aria-current={group.id === id ? "true" : undefined}>
              <Link data-press="" href={"/g/" + encodeURIComponent(group.id)} replace onNavigate={event => {
                if (group.id === id && location.pathname === "/g/" + encodeURIComponent(id)) {
                  event.preventDefault();
                  close();
                } else closeForLink(close);
              }} className={phone ? undefined : styles.switchGroup}
                aria-current={group.id === id ? "page" : undefined}>
                {phone && <Avatar person={{ name: group.name, photo: group.photo }} size={40} />}
                <span>{group.name}</span>
                {!phone && <span className={styles.faces}><Faces people={group.members} /></span>}
              </Link>
              <Link data-press="" href={!phone && group.admin ? "/g/" + encodeURIComponent(group.id) + "/admin" : peopleHref(group.id)}
                replace onNavigate={() => closeForLink(close)} className={phone ? undefined : styles.pencil}
                aria-label={!phone && group.admin ? t.manageName(group.name) : phone ? t.people + " · " + group.name : t.people}>
                {!phone && group.admin ? <Pencil aria-hidden /> : <Users aria-hidden />}
              </Link>
            </div>
          ))}
          <NewGroupLink creation={menu.creation} className={styles.create} href={"/g/" + encodeURIComponent(id) + "/nuevo"} close={close} />
        </div>
      </Sheet>
    </div>
  );
}
