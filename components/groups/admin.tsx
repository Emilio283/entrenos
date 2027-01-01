"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Link as LinkIcon, Pencil } from "lucide-react";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { Button } from "../ui/button";
import type { Member } from "@/lib/domain/types";
import { Editor } from "./editor";
import styles from "./groups.module.css";

type Row = Member & { email: string | null; admin: boolean };

export function Admin({ id, name, people, listed }: {
  id: string; name: string; people: Row[]; listed: boolean;
}) {
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const [editing, setEditing] = useState<Row | null | undefined>();
  const [link, setLink] = useState("");
  const href = "/g/" + id;
  async function copy() {
    const url = location.origin + href;
    try {
      await navigator.clipboard.writeText(url);
      setLink(t.copied);
      setTimeout(() => setLink(""), 1800);
    } catch {
      setLink(url);
    }
  }
  return (
    <main className={styles.page}>
      <div className={styles.row}>
        <Link href={listed ? href : "/?groups=1"} aria-label={labels.back}><ArrowLeft aria-hidden /></Link>
        <h1>{name}</h1>
        <IconButton icon={LinkIcon} label={t.copy} onClick={copy} />
      </div>
      <output className={styles.feedback}>{link}</output>
      <section>
        <div className={styles.row}>
          <h2>{t.people} · {people.length.toLocaleString(locale)}</h2>
          <Button onClick={() => setEditing(null)}>{t.add}</Button>
        </div>
        {people.map(person => {
          const content = <>
            <Avatar person={person} size={44} />
            <span><strong>{person.name}</strong>
              <small>{person.email}</small>
              {person.admin ? <small>{t.admin}</small> : !person.joined && <small>{t.pending}</small>}
            </span>
          </>;
          return person.admin
            ? <div key={person.id} className={styles.person}>{content}</div>
            : <button key={person.id} className={styles.person} onClick={() => setEditing(person)}>
                {content}<Pencil aria-label={t.edit} />
              </button>;
        })}
      </section>
      {editing !== undefined && <Editor group={id} person={editing ?? undefined} close={() => setEditing(undefined)} />}
    </main>
  );
}
