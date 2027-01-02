"use client";

import { Feedback } from "@/components/ui/feedback";
import { List } from "@/components/ui/list";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRefresh } from "@/components/ui/use-refresh";
import { ArrowLeft, LogOut, Pencil, Plus, Trash2 } from "lucide-react";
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
import { SheetSlot } from "../ui/sheet";
import { Editor } from "./editor";
import { TypeList } from "./type-list";
import { ForYou } from "./for-you";
import { useGroupUndo } from "./undo";
import { useGone } from "../ui/undo";
import styles from "./groups.module.css";

function Identity({ person, group }: { person: Row; group: string }) {
  const { t: { groups: t } } = useText();
  const details = <>
    <Avatar person={person} size={36} />
    <span><strong>{person.self ? t.you(person.name) : person.invitation && person.email ? person.email : person.name}</strong>
      {!person.invitation && !person.joined && person.email && <small>{person.email}</small>}
      <small>{!person.joined ? t.pending : person.invitation ? t.awaiting : person.admin ? t.admin : person.email}</small>
    </span>
  </>;
  return person.joined && !person.invitation ?
    <Link data-press="" className={styles.identity} href={"/g/" + encodeURIComponent(group) + "/personas/" + encodeURIComponent(person.id)}>
      {details}
    </Link> : <div className={styles.identity}>{details}</div>;
}

export function Admin({ leave, id, name, people, types, names, line = "", muted = false }: {
  line?: string; muted?: boolean;
  leave?: boolean; id: string; name: string; people: Row[]; types?: GroupType[]; names: string[];
}) {
  const me = people.find(person => person.self);
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const refresh = useRefresh();
  const router = useRouter();
  const undo = useGroupUndo();
  const list = useGone(people, person => person.invitation ?? person.id);
  const [editing, setEditing] = useState<Row | "add" | "rename">();
  const [decision, setDecision] = useState<Decision | undefined>(leave && me ? { action: "leave", person: me } : undefined);
  const submitting = useRef(false);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [share, setShare] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const href = "/g/" + id;

  useEffect(() => {
    const auto = sessionStorage.getItem("share:" + id);
    if (auto) {
      sessionStorage.removeItem("share:" + id);
      queueMicrotask(() => setShare(auto));
    }
    if (!types) return;
    const update = () => { if (!document.hidden) refresh({ keepDraft: true }); };
    window.addEventListener("focus", update);
    const timer = setInterval(update, 60000);
    return () => {
      window.removeEventListener("focus", update);
      clearInterval(timer);
    };
  }, [id, refresh, types]);

  function run({ action, person }: Decision | { action: "promote"; person: Row }, replacement?: string) {
    if (busy || submitting.current) return;
    submitting.current = true;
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
          if (result.undo) list.remove(person, { text: t.withdrawn, undo: undo(result.undo) });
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
          if (action === "remove") list.remove(person!, { text: t.removed(person!.name || person!.email || ""), undo: undo(code.undo) });
          setDecision(undefined);
          await refresh();
        }
      } catch {
        setError(action === "destroy" ? labels.camera.eraseFailed : t.failed);
      } finally {
        submitting.current = false;
      }
    });
  }

  function select(person: Row, action: PersonAction) {
    setError("");
    if (action === "edit") setEditing(person);
    else if (action === "remove" || person.self) setDecision({ action: action === "remove" ? action : "demote", person });
    else run({ action, person });
  }

  const question = decision && <Confirm key={decision.action + (decision.person?.id ?? "")} decision={decision}
    name={name} people={people} busy={busy} error={error} returnFocus={trigger}
    run={replacement => run(decision, replacement)} close={() => { setDecision(undefined); setError(""); }} />;
  return (
    <main className={styles.page + " " + styles.management} onFocus={event => {
      if (event.target instanceof HTMLButtonElement && event.target.hasAttribute("aria-haspopup")) trigger.current = event.target;
    }}>
      <div className={styles.row}>
        <Link data-press="" href={me ? href : "/?groups=1"} replace aria-label={labels.back} onNavigate={event => {
          if (!canGoBack(window)) return;
          event.preventDefault();
          router.back();
        }}><ArrowLeft aria-hidden /></Link>
        <h1>{name}</h1>
        {types && <IconButton label={t.rename} icon={Pencil} onClick={() => setEditing("rename")} />}
      </div>
      {me && <ForYou id={id} line={line} muted={muted} />}
      <div className={styles.sections}>
        <section>
          <h2>{t.people} · {people.length.toLocaleString(locale)}</h2>
          <List key={share} expanded={!!share} names={list.names(p => [p.name, p.email].join(" "))}>{list.render(person => (
            <>
              <div data-waiting={person.invitation ? true : undefined} className={styles.person}>
                <Identity person={person} group={id} />
                {types && !person.email && <Button kind="quiet" onClick={() => select(person, "edit")}>{t.addEmail}</Button>}
                {types && !person.joined && person.email &&
                  <ShareInvitation group={id} invitation={person.invitation} email={person.email} name={name}
                    auto={share === (person.invitation ?? person.id)} />}
                {types && <PersonMenu person={person} select={action => select(person, action)} />}
              </div>
              {person.undo && <div className={styles.undoEmail}><EmailUndo id={person.undo} mine={person.self} /></div>}
              {decision?.person?.id === person.id && decision.action !== "leave" && question}
            </>
          ), styles.person)}</List>
          {types && <button data-press="" className={styles.peopleAdd} onClick={() => setEditing("add")}><Plus aria-hidden />{t.add}</button>}
          {error && !decision && <Feedback>{error}</Feedback>}
        </section>
        {types && <TypeList group={id} types={types} />}
      </div>
      <div className={styles.end}>
        {me && <button data-press="" hidden={decision?.action === "leave"} aria-expanded={decision?.action === "leave"}
          onClick={event => { trigger.current = event.currentTarget; setError(""); setDecision({ action: "leave", person: me }); }}>
          <LogOut aria-hidden />{t.leave}
        </button>}
        {decision?.action === "leave" && question}
        {types && <button data-press="" hidden={decision?.action === "destroy"} aria-expanded={decision?.action === "destroy"}
          className={styles.danger} onClick={event => {
            trigger.current = event.currentTarget;
            setError("");
            setDecision({ action: "destroy" });
          }}>
          <Trash2 aria-hidden />{t.destroy}
        </button>}
        {decision?.action === "destroy" && question}
      </div>
      <SheetSlot>{editing && <Editor key={typeof editing === "object" ? "edit:" + editing.id : editing}
        people={people} edit={person => select(person, "edit")} group={id} added={setShare} names={names} rename={editing === "rename" ? name : undefined}
        person={typeof editing === "object" ? editing : undefined}
        emails={people.flatMap(p => p !== editing && p.email ? [p.email.toLowerCase()] : [])}
        close={() => setEditing(undefined)} />}</SheetSlot>
    </main>
  );
}
