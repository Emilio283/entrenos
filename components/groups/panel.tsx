"use client";

import Link from "next/link";
import { Check, Pencil, Plus } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { Faces } from "../ui/faces";
import { Sheet } from "../ui/sheet";
import styles from "./groups.module.css";

export type GroupMenu = {
  groups: { name: string; id: string; admin: boolean; members: Member[] }[];
  creator: boolean;
};

export function Panel({ menu, close, create }: { menu: GroupMenu; close: () => void; create: () => void }) {
  const { t: { groups: t } } = useText();
  const { id } = useGroup();
  return (
    <Sheet open title={menu.groups.length > 1 ? t.switch : t.group} kind="panel" onClose={close}>
      <div className={styles.menu}>
        {menu.groups.map(group => (
          <div className={styles.line} key={group.id}>
            <Link href={"/g/" + group.id} onClick={close} className={styles.switchGroup}
              aria-current={group.id === id ? "page" : undefined}>
              <span>
                {group.name}
                <span className={styles.faces}><Faces people={group.members} /></span>
              </span>
              {group.id === id && <Check aria-hidden />}
            </Link>
            {group.admin && (
              <Link href={"/g/" + group.id + "/admin"} onClick={close}
                className={styles.pencil} aria-label={t.manageName(group.name)}>
                <Pencil aria-hidden />
              </Link>
            )}
          </div>
        ))}
        {menu.creator && <button className={styles.create} onClick={create}><Plus aria-hidden />{t.create}</button>}
      </div>
    </Sheet>
  );
}
