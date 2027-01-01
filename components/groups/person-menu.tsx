"use client";

import { LogOut, Pencil, ShieldMinus, ShieldPlus, UserMinus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changeRole } from "@/app/g/[group]/admin/actions";
import type { RoleAction } from "@/lib/domain/groups";
import type { Member } from "@/lib/domain/types";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { Button } from "../ui/button";
import { Menu, type MenuItem } from "../ui/menu";
import { Sheet } from "../ui/sheet";
import styles from "./groups.module.css";

export type Row = Member & { email: string | null; admin: boolean; self: boolean };

export function PersonMenu({ group, person, people, edit }: {
  group: string; person: Row; people: Row[]; edit: () => void;
}) {
  const { t: { groups: t } } = useText();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<RoleAction | null>(null);
  const [error, setError] = useState("");
  const others = people.filter(p => p.id !== person.id);
  const handover = person.self && !others.some(p => p.admin);
  const choices = others.filter(p => p.joined);
  const title = confirm === "remove" ? t.confirm(person.name) : confirm === "leave" ? t.leave : t.stepDown;

  function close() {
    setConfirm(null);
    setError("");
  }

  function run(action: RoleAction, replacement?: string) {
    start(async () => {
      try {
        const code = await changeRole(group, person.id, action, replacement);
        if (code) {
          setError(code === "last_admin" ? t.handover : t.failed);
          router.refresh();
          return;
        }
        close();
        if (person.self) router.replace(action === "leave" ? "/" : "/g/" + group);
        else router.refresh();
      } catch {
        setError(t.failed);
      }
    });
  }

  const items: MenuItem[] = [{ label: t.edit, icon: Pencil, onSelect: edit }];
  if (person.self) {
    items.push(
      { label: t.stepDown, icon: ShieldMinus, onSelect: () => setConfirm("demote") },
      { label: t.leave, icon: LogOut, onSelect: () => setConfirm("leave") },
    );
  } else {
    if (person.joined && people.some(p => p.self)) {
      items.push(person.admin
        ? { label: t.demote, icon: ShieldMinus, onSelect: () => run("demote") }
        : { label: t.promote, icon: ShieldPlus, onSelect: () => run("promote") });
    }
    items.push({ label: t.remove, icon: UserMinus, onSelect: () => setConfirm("remove") });
  }

  return <>
    <Menu label={t.options(person.name)} items={pending ? [] : items} />
    {error && !confirm && <small role="alert">{error}</small>}
    {confirm && <Sheet open title={title} kind="bottom" onClose={close}>
      <div className={styles.stack}>
        <h2>{title}</h2>
        {confirm === "remove" && <p>{t.warning}</p>}
        {handover ? <>
          <p>{choices.length ? t.handover : t.wait}</p>
          {choices.map(p => <Button key={p.id} disabled={pending} kind="quiet" onClick={() => run(confirm, p.id)}>
            <Avatar person={p} size={32} />{p.name}
          </Button>)}
        </> : <Button disabled={pending} onClick={() => run(confirm)}>
          {confirm === "remove" ? t.remove : title}
        </Button>}
        {error && <p role="alert">{error}</p>}
        <Button kind="quiet" disabled={pending} onClick={close}>{t.cancel}</Button>
      </div>
    </Sheet>}
  </>;
}
