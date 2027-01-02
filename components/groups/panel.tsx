"use client";

import { List } from "@/components/ui/list";
import { useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Plus, Users } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { Faces } from "../ui/faces";
import { Sheet } from "../ui/sheet";
import { Avatar } from "../avatar";
import { IconButton } from "../ui/icon-button";
import { Editor } from "./editor";
import s from "./panel.module.css";
import { closeForLink } from "../ui/track-back";
import styles from "./groups.module.css";

export function peopleHref(id: string) {
  return "/g/" + encodeURIComponent(id) + "/admin?view=people";
}

export type GroupMenu = {
  groups: { name: string; id: string; admin: boolean; members: Member[] }[];
  creator: boolean;
};

export function Panel({ menu, close, create, phone = false, open = true, anchor }: {
  menu: GroupMenu; close: () => void; create?: () => void; phone?: boolean; open?: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
}) {
  const { t: copy } = useText();
  const t = copy.groups;
  const { id } = useGroup();
  const [creating, setCreating] = useState(false);
  // Keep the selector's history entry while editing. Editor owns the email step.
  const createButton = useRef<HTMLButtonElement>(null);
  const back = () => {
    setCreating(false);
    queueMicrotask(() => createButton.current?.focus({ preventScroll: true }));
  };
  const title = phone ? copy.post.groups : menu.groups.length > 1 ? t.switch : t.group;
  return (
    <div className={s.host}>
      <Sheet open={open} anchor={anchor} title={creating ? t.create : title} kind={phone ? "full" : "panel"}
        onClose={creating ? back : close}>
        {creating ? <div className={s.editor} onKeyDown={event => {
          if (event.key === "Escape") event.preventDefault();
        }}>
          <Editor page names={menu.groups.map(item => item.name)} close={back} />
        </div> : <div className={phone ? s.groups : styles.menu}>
          {phone && <header>
            <IconButton icon={ArrowLeft} label={copy.back} onClick={close} />
            <h1>{title}</h1>
          </header>}
          <List names={menu.groups.map(g => g.name)} expanded>{menu.groups.map(group => (
            <div className={phone ? s.group : styles.line} key={group.id} aria-current={group.id === id ? "true" : undefined}>
              <Link data-press="" href={"/g/" + encodeURIComponent(group.id)} replace onNavigate={event => {
                if (group.id === id && location.pathname === "/g/" + encodeURIComponent(id)) {
                  event.preventDefault();
                  close();
                } else closeForLink(close);
              }} className={phone ? undefined : styles.switchGroup}
                aria-current={group.id === id ? "page" : undefined}>
                {phone && <Avatar person={{ name: group.name, photo: null }} size={40} />}
                <span>{group.name}</span>
                {!phone && <span className={styles.faces}><Faces people={group.members} /></span>}
              </Link>
              <Link data-press="" href={!phone && group.admin ? "/g/" + encodeURIComponent(group.id) + "/admin" : peopleHref(group.id)}
                replace onNavigate={() => closeForLink(close)} className={phone ? undefined : styles.pencil}
                aria-label={!phone && group.admin ? t.manageName(group.name) : phone ? t.people + " · " + group.name : t.people}>
                {!phone && group.admin ? <Pencil aria-hidden /> : <Users aria-hidden />}
              </Link>
            </div>
          ))}</List>
          {menu.creator && <button ref={createButton} data-press="" className={styles.create} onClick={create ?? (() => setCreating(true))}><Plus aria-hidden />{t.create}</button>}
        </div>}
      </Sheet>
    </div>
  );
}
