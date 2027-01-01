"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Link as LinkIcon, LogOut, Pencil, Plus, Trash2 } from "lucide-react";
import { changeRole, deleteGroup } from "@/app/g/[group]/admin/actions";
import type { GroupType } from "@/lib/domain/types";
import { EmailUndo } from "../people/email-undo";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { closeForLink } from "../ui/track-back";
import { Sheet } from "../ui/sheet";
import { IconButton } from "../ui/icon-button";
import { PersonMenu, type Row, type PersonAction } from "./person-menu";
import { Confirm, type Decision } from "./decision";
import { Editor } from "./editor";
import { TypeList } from "./type-list";
import { useGroupUndo } from "./undo";
import styles from "./groups.module.css";

export function Admin({ leave, id, name, people, types, names }: {
  leave?: boolean; id: string; name: string; people: Row[]; types?: GroupType[]; names: string[];
}) {
  const me = people.find(person => person.self);
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const router = useRouter();
  const offer = useGroupUndo();
  const [editing, setEditing] = useState<Row | "add" | "rename">();
  const [decision, setDecision] = useState<Decision | undefined>(leave && me ? { action: "leave", person: me } : undefined);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const timer = useRef<number>(undefined);
  const href = "/g/" + id;

  async function copy() {
    const url = location.origin + "/?" + new URLSearchParams({ group: id, title: name });
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(url);
      setLink(t.copied);
      timer.current = window.setTimeout(() => setLink(""), 6000);
    } catch {
      setLink(url);
    }
  }

  function run({ action, person }: Decision | { action: "promote"; person: Row }, replacement?: string) {
    setError("");
    start(async () => {
      try {
        const code = action === "destroy" ? await deleteGroup(id, name)
          : await changeRole(id, person!.id, action, replacement);
        if (typeof code === "string") {
          setError(code === "last_admin" ? t.handover : code === "conflict" ? t.conflict : t.failed);
          router.refresh();
          return;
        }
        if (action === "leave" || action === "destroy" || person?.self) {
          closeForLink(() => setDecision(undefined));
          router.replace("/?groups=1&undo=" + code.undo);
        } else {
          offer(code.undo);
          setDecision(undefined);
          router.refresh();
        }
      } catch {
        setError(t.failed);
      }
    });
  }

  function select(person: Row, action: PersonAction) {
    setError("");
    if (action === "edit") setEditing(person);
    else if (action === "remove" || person.self) setDecision({ action: action === "remove" ? action : "demote", person });
    else run({ action, person });
  }

  return (
    <main className={styles.page}>
      <div className={styles.row}>
        <Link href={me ? href : "/?groups=1"} aria-label={labels.back}><ArrowLeft aria-hidden /></Link>
        <h1>{name}</h1>
        {types && <IconButton label={t.rename} icon={Pencil} onClick={() => setEditing("rename")} />}
        <IconButton icon={LinkIcon} label={t.copy} onClick={copy} />
      </div>
      {link === t.copied && <output className={styles.feedback}>{link}</output>}
      {link && link !== t.copied && <Sheet open kind="bottom" title={t.link} onClose={() => setLink("")}>
        <div className={styles.stack}>
          <h2>{t.link}</h2>
          <input aria-label={t.link} value={link} readOnly onClick={event => event.currentTarget.select()} />
        </div>
      </Sheet>}
      {types && <TypeList group={id} types={types} />}
      <section>
        <h2>{t.people} · {people.length.toLocaleString(locale)}</h2>
        {people.map(person => (
          <div key={person.id} className={styles.person}>
            <Avatar person={person} size={40} />
            <span><strong>{person.self ? t.you(person.name) : !person.joined && person.email ? person.email : person.name}</strong>
              <small>{!person.joined ? t.pending : person.admin ? t.admin : person.email}</small>
            </span>
            {person.undo && <EmailUndo id={person.undo} mine={person.self} />}
            {types && <PersonMenu person={person} select={action => select(person, action)} />}
          </div>
        ))}
        {types && <button className={styles.peopleAdd} onClick={() => setEditing("add")}><Plus aria-hidden />{t.add}</button>}
        {error && !decision && <p role="alert">{error}</p>}
        <div className={styles.end}>
          {me && <button onClick={() => setDecision({ action: "leave", person: me })}>
            <LogOut aria-hidden />{t.leave}
          </button>}
          {types && <button className={styles.danger} onClick={() => setDecision({ action: "destroy" })}>
            <Trash2 aria-hidden />{t.destroy}
          </button>}
        </div>
      </section>
      {editing && <Editor group={id} names={names} rename={editing === "rename" ? name : undefined}
        person={typeof editing === "object" ? editing : undefined}
        emails={people.flatMap(p => p !== editing && p.email ? [p.email.toLowerCase()] : [])}
        close={() => setEditing(undefined)} />}
      {decision && <Confirm decision={decision} name={name} people={people} busy={busy} error={error}
        run={replacement => run(decision, replacement)} close={() => { setDecision(undefined); setError(""); }} />}
    </main>
  );
}
