"use client";

import { useText } from "../language";
import { Button } from "../ui/button";
import { Feedback } from "../ui/feedback";
import field from "../ui/field.module.css";
import { Sheet } from "../ui/sheet";
import type { GroupMenu } from "./panel";
import styles from "./groups.module.css";

export async function lostAdminRights(id: string) {
  try {
    const response = await fetch("/api/groups", { cache: "no-store" });
    if (!response.ok) return false;
    const { groups }: GroupMenu = await response.json();
    return groups.find(group => group.id === id)?.admin === false;
  } catch {
    return false;
  }
}

export function LossActions({ close }: { close: () => void }) {
  const { t } = useText();
  return <>
    <Feedback className={styles.loss}>{t.groups.lostAdmin}</Feedback>
    <Button onClick={close}>{t.ui.close}</Button>
  </>;
}

export function LossSheet({ draft, onClose }: {
  draft?: { label: string; value: string }; onClose: () => void;
}) {
  const { t } = useText();
  const title = draft?.label ?? t.groups.permissions;
  return <Sheet open title={title} kind="bottom" onClose={onClose}>
    <div className={styles.stack}>
      <h2>{title}</h2>
      {draft && <input className={field.field} aria-label={title} value={draft.value} readOnly />}
      <LossActions close={onClose} />
    </div>
  </Sheet>;
}
