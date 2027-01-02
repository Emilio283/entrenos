"use client";

import { Avatar } from "@/components/avatar";
import { useText } from "@/components/language";
import type { Member } from "@/lib/domain/types";
import styles from "./controls.module.css";

export function Faces({ people, size = 30 }: { people: Member[]; size?: 30 | 32 | 34 }) {
  const { locale } = useText();
  if (!people.length) return null;
  const visible = people.slice(0, 3);
  const extra = people.length - visible.length;
  return (
    <span className={styles.faces} data-size={size} aria-hidden>
      {visible.map(person => <Avatar key={person.id} person={person} size={size} />)}
      {extra > 0 && <b>{new Intl.NumberFormat(locale, { signDisplay: "always" }).format(extra)}</b>}
    </span>
  );
}
