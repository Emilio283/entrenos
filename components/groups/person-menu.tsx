"use client";

import { Ellipsis, Pencil, Shield, UserMinus, X } from "lucide-react";
import { useRef, useState } from "react";
import type { Member } from "@/lib/domain/types";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { menuIndex } from "../ui/menu";
import { Overlay } from "../ui/overlay";
import styles from "./groups.module.css";

export type Row = Member & { count?: number; invitation?: string; undo?: string; fixed?: boolean; email: string | null; admin: boolean; self: boolean };
export type PersonAction = "edit" | "remove" | "promote" | "demote";

export function PersonMenu({ person, select }: { person: Row; select: (action: PersonAction) => void }) {
  const { t: labels } = useText();
  const t = labels.groups;
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const label = (person.invitation || !person.joined) && person.email ? person.email : person.name;
  const action = !person.email || person.invitation || !person.joined ? "edit" : person.admin ? "demote" : "promote";
  const Icon = action === "edit" ? Pencil : Shield;
  const close = () => setOpen(false);
  function choose(key: PersonAction) {
    close();
    select(key);
  }
  return <>
    <IconButton ref={anchor} label={t.options(label)} icon={Ellipsis} aria-haspopup="menu" aria-expanded={open}
      onClick={event => { event.currentTarget.focus(); setOpen(true); }} />
    {open && <Overlay kind="menu" anchor={anchor} title={label} onClose={close}>
      <div className={styles.personMenu}>
        <div className={styles.mobile}>
          <Avatar person={person} size={40} /><strong>{label}</strong>
          <IconButton label={labels.ui.close} icon={X} onClick={close} />
        </div>
        <div role="menu" aria-label={label} onKeyDown={event => {
          const items = Array.from(event.currentTarget.querySelectorAll("button"));
          const index = menuIndex(event.key, items.indexOf(event.target as HTMLButtonElement), items.length);
          if (index === undefined) return;
          event.preventDefault();
          items[index].focus();
        }}>
          <button role="menuitem" onClick={() => choose(action)}>
            <Icon aria-hidden />{!person.email ? t.addEmail : person.self ? t.stepDown : t[action]}
          </button>
          {person.email && !person.invitation && person.joined && !person.self && !person.admin && !person.fixed &&
            <button role="menuitem" onClick={() => choose("edit")}><Pencil aria-hidden />{labels.person.change}</button>}
          {!person.self && <button role="menuitem" className={styles.danger} onClick={() => choose("remove")}>
            <UserMinus aria-hidden />{person.invitation ? t.withdraw : t.remove}
          </button>}
        </div>
      </div>
    </Overlay>}
  </>;
}
