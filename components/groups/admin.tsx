"use client";

import { useEffect, useEffectEvent, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRefresh } from "@/components/ui/use-refresh";
import { ArrowLeft, LogOut, Pencil, Trash2 } from "lucide-react";
import { changeRole, deleteGroup } from "@/app/g/[group]/admin/actions";
import type { GroupType } from "@/lib/domain/types";
import { canGoBack } from "../gallery/back";
import { EmailUndo } from "../people/email-undo";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { closeForLink } from "../ui/track-back";
import { ShareInvitation } from "./share-invitation";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { PersonMenu, type Row, type PersonAction } from "./person-menu";
import { Confirm, type Decision } from "./decision";
import { Editor } from "./editor";
import { TypeList } from "./type-list";
import { ForYou } from "./for-you";
import { Invitations, PeopleHeading } from "./people-block";
import { useGroupUndo } from "./undo";
import type { Creation } from "@/lib/access";
import { NewGroupLink } from "./wizard";
import controls from "../ui/controls.module.css";
import styles from "./groups.module.css";

export function Admin({ link, leave, edit, creation, id, name, people, types, names, line = "", muted = false }: {
  line?: string; muted?: boolean;
  link?: boolean; leave?: boolean; edit?: string; creation?: Creation; id: string; name: string; people: Row[]; types?: GroupType[]; names: string[];
}) {
  const me = people.find(person => person.self);
  const { t: labels } = useText();
  const t = labels.groups;
  const refresh = useRefresh();
  const router = useRouter();
  const offer = useGroupUndo();
  const toEdit = () => people.find(person => person.id === edit && !person.email);
  const [editing, setEditing] = useState<Row | "rename" | undefined>(toEdit);
  const [decision, setDecision] = useState<Decision | undefined>(leave && me ? { action: "leave", person: me } : undefined);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [share, setShare] = useState<string>();
  const href = "/g/" + id;
  const members = people.filter(person => !person.invitation);
  const invited = people.filter(person => person.invitation);

  const openEdit = useEffectEvent(() => setEditing(toEdit()));
  useEffect(() => { if (edit) queueMicrotask(openEdit); }, [edit]);

  useEffect(() => {
    if (!types) return;
    const update = () => { if (!document.hidden) refresh({ keepDraft: true }); };
    window.addEventListener("focus", update);
    const timer = setInterval(update, 60000);
    return () => {
      window.removeEventListener("focus", update);
      clearInterval(timer);
    };
  }, [refresh, types]);

  function run({ action, person }: Decision | { action: "promote"; person: Row }, replacement?: string) {
    setError("");
    start(async () => {
      try {
        if (person?.invitation) {
          const response = await fetch("/api/me/invitations", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: person.invitation, action: "withdraw" }),
          });
          if (!response.ok) throw new Error();
          const result = await response.json();
          if (result.undo) offer(result.undo, { message: t.withdrawn });
          setDecision(undefined);
          await refresh();
          return;
        }
        const code = action === "destroy" ? await deleteGroup(id, name)
          : await changeRole(id, person!.id, action, replacement);
        if (typeof code === "string") {
          setError(code === "last_admin" ? t.handover : code === "conflict" ? t.conflict : t.failed);
          await refresh();
          return;
        }
        if (action === "leave" || action === "destroy" || person?.self) {
          closeForLink(() => setDecision(undefined));
          router.replace("/?groups=1&undo=" + code.undo);
        } else {
          offer(code.undo);
          setDecision(undefined);
          await refresh();
        }
      } catch {
        setError(action === "destroy" ? labels.camera.eraseFailed : t.failed);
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
        <Link href={me ? href : "/?groups=1"} replace aria-label={labels.back} onNavigate={event => {
          if (!canGoBack(window)) return;
          event.preventDefault();
          router.back();
        }}><ArrowLeft aria-hidden /></Link>
        <h1>{name}</h1>
        {types && <IconButton label={t.rename} icon={Pencil} onClick={() => setEditing("rename")} />}
      </div>
      {link && <div className={styles.linking}>
        <p>{labels.home.admin}</p>
        <Link className={controls.button} data-kind="primary" href="/?groups=1&link=1">{labels.home.link}</Link>
      </div>}
      {me && <ForYou id={id} line={line} muted={muted} />}
      <section>
        <PeopleHeading id={id} member={!!me} count={members.length} admin={!!types} />
        {members.map(person => (
          <div key={person.id} className={styles.person}>
            <Avatar person={person} size={40} />
            <span><strong>{person.self ? t.you(person.name) : person.name}</strong>
              {!person.joined && person.email && <small>{person.email}</small>}
              <small>{!person.joined ? t.pending : person.admin ? t.admin : person.email}</small>
            </span>
            {types && !person.email && <Button kind="quiet" onClick={() => select(person, "edit")}>{t.addEmail}</Button>}
            {types && !person.joined && person.email &&
              <ShareInvitation group={id} email={person.email} name={name}
                auto={share === person.id} />}
            {person.undo && <EmailUndo id={person.undo} mine={person.self} />}
            {types && <PersonMenu person={person} select={action => select(person, action)} />}
          </div>
        ))}
        {types && <Invitations id={id} name={name} items={invited} auto={share}
          menu={person => <PersonMenu person={person} select={action => select(person, action)} />} />}
        {creation && <NewGroupLink creation={creation} href={href + "/nuevo"} />}
        {error && !decision && <p role="alert">{error}</p>}
      </section>
      {types && <TypeList group={id} types={types} />}
      <div className={styles.end}>
          {me && <button onClick={() => setDecision({ action: "leave", person: me })}>
            <LogOut aria-hidden />{t.leave}
          </button>}
          {types && <button className={styles.danger} onClick={() => setDecision({ action: "destroy" })}>
            <Trash2 aria-hidden />{t.destroy}
          </button>}
      </div>
      {editing && <Editor key={typeof editing === "object" ? "edit:" + editing.id : editing} group={id} added={setShare} names={names} rename={editing === "rename" ? name : undefined}
        person={typeof editing === "object" ? editing : undefined}
        emails={people.flatMap(p => p !== editing && p.email ? [p.email.toLowerCase()] : [])}
        close={() => setEditing(undefined)} />}
      {decision && <Confirm decision={decision} name={name} people={people} busy={busy} error={error}
        run={replacement => run(decision, replacement)} close={() => { setDecision(undefined); setError(""); }} />}
    </main>
  );
}
