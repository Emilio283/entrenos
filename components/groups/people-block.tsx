"use client";

import { ReturnLink } from "../ui/return-link";
import { ArrowLeft, ArrowRight, Mail, Plus } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { ShareInvitation } from "./share-invitation";
import { groupPath } from "./panel";
import type { Row } from "./person-menu";
import styles from "./people-block.module.css";

export type Invited = { id: string; email: string };
const size = 4;

export function PeopleHeading({ id, count, admin, member = true }: { id: string; count: number; admin: boolean; member?: boolean }) {
  const { t: { groups: t }, locale } = useText();
  return <div className={styles.heading}>
    <h2>{t.people} · {count.toLocaleString(locale)}</h2>
    {admin && <ReturnLink data-press="" href={groupPath(id, member, "add")}><Plus aria-hidden />{t.add}</ReturnLink>}
  </div>;
}

export function Invitations<T extends Invited | Row>({ id, name, items, rows, menu, below, auto }: {
  id: string; name: string; items: T[]; rows?: (line: (item: T) => ReactNode, className: string) => ReactNode[]; menu?: (item: T) => ReactNode; below?: (item: T) => ReactNode; auto?: string;
}) {
  const { t } = useText();
  const [chosen, turn] = useState(0);
  function line(item: T) {
    const invitation = "invitation" in item && item.invitation ? item.invitation : item.id;
    return <><div className={styles.line}>
      <Mail aria-hidden />
      <span title={item.email ?? undefined}>{item.email}<small>{t.groups.awaiting}</small></span>
      <ShareInvitation group={id} invitation={invitation} email={item.email ?? ""} name={name} auto={auto === invitation} />
      {menu?.(item)}
    </div>{below?.(item)}</>;
  }
  const all = rows ? rows(line, styles.line) : items.map(item => <Fragment key={item.id}>{line(item)}</Fragment>);
  if (!all.length) return null;
  const pages = Math.ceil(all.length / size);
  const page = Math.min(chosen, pages - 1);
  return <div className={styles.invitations}>
    <div className={styles.heading}>
      <h3>{t.groups.invitations} · {items.length}</h3>
      {pages > 1 && <div>
        <IconButton icon={ArrowLeft} label={t.groups.previous} disabled={!page} onClick={() => turn(page - 1)} />
        <small>{page + 1} / {pages}</small>
        <IconButton icon={ArrowRight} label={t.groups.next} disabled={page === pages - 1} onClick={() => turn(page + 1)} />
      </div>}
    </div>
    {all.slice(page * size, (page + 1) * size)}
  </div>;
}

export function PeopleBlock({ id, name, count, admin, invitations }: {
  id: string; name: string; count: number; admin: boolean; invitations: Invited[];
}) {
  return <section className={styles.block}>
    <PeopleHeading id={id} count={count} admin={admin} />
    <Invitations id={id} name={name} items={invitations} />
  </section>;
}
