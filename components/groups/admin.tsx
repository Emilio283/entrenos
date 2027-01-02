"use client";

import { Feedback } from "@/components/ui/feedback";
import { List } from "@/components/ui/list";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSaveTask } from "@/components/ui/use-save-task";
import { ArrowLeft, LogOut, Pencil, Trash2 } from "lucide-react";
import { changeRole, deleteGroup } from "@/app/g/[group]/admin/actions";
import type { GroupType } from "@/lib/domain/types";
import { canGoBack } from "../gallery/back";
import { EmailUndo } from "../people/email-undo";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { afterBack, closeForLink } from "../ui/track-back";
import { ShareInvitation } from "./share-invitation";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { PersonMenu, type Row, type PersonAction } from "./person-menu";
import { Confirm, destination, type Decision } from "./decision";
import { peopleHref, type GroupMenu } from "./panel";
import { Sheet, SheetSlot } from "../ui/sheet";
import { Editor } from "./editor";
import { TypeList } from "./type-list";
import { ForYou } from "./for-you";
import { Invitations, PeopleHeading } from "./people-block";
import { useGroupUndo } from "./undo";
import type { Creation } from "@/lib/access";
import { NewGroupLink } from "./wizard";
import controls from "../ui/controls.module.css";
import { useGone } from "../ui/undo";
import styles from "./groups.module.css";

function Identity({ person, group }: { person: Row; group: string }) {
  const { t: { groups: t } } = useText();
  const details = <>
    <Avatar person={person} size={36} />
    <span><strong>{person.self ? t.you(person.name) : person.name}</strong>
      {!person.joined && person.email && <small>{person.email}</small>}
      <small>{!person.joined ? t.pending : person.admin ? t.admin : person.email}</small>
    </span>
  </>;
  return person.joined ?
    <Link data-press="" className={styles.identity} href={"/g/" + encodeURIComponent(group) + "/personas/" + encodeURIComponent(person.id)}>
      {details}
    </Link> : <div className={styles.identity}>{details}</div>;
}

export function Admin({ link, leave, edit, creation, id, name, people, types: editable, names, line = "", muted = false }: {
  line?: string; muted?: boolean;
  link?: boolean; leave?: boolean; edit?: string; creation?: Creation; id: string; name: string; people: Row[]; types?: GroupType[]; names: string[];
}) {
  const [loss, setLoss] = useState<"open" | "closed">();
  const types = loss ? undefined : editable;
  const me = people.find(person => person.self);
  const { t: labels } = useText();
  const t = labels.groups;
  const { busy, start, refresh } = useSaveTask();
  const router = useRouter();
  const undo = useGroupUndo();
  const members = people.filter(person => !person.invitation).map(person => loss
    ? { ...person, admin: !person.self && person.admin, email: null, undo: undefined } : person);
  const invited = people.filter(person => person.invitation);
  const memberRows = useGone(members, person => person.id);
  const invitedRows = useGone(invited, person => person.invitation!);
  const toEdit = () => types && people.find(person => person.id === edit && !person.email);
  const [editing, setEditing] = useState<Row | "rename" | undefined>(toEdit);
  const [decision, setDecision] = useState<Decision | undefined>(leave && me ? { action: "leave", person: me } : undefined);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [share, setShare] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const href = "/g/" + id;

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

  async function onForbidden() {
    try {
      const response = await fetch("/api/groups", { cache: "no-store" });
      if (!response.ok) return false;
      const { groups }: GroupMenu = await response.json();
      if (groups.find(group => group.id === id)?.admin !== false) return false;
    } catch {
      return false;
    }
    setLoss("open");
    setEditing(current => current === "rename" ? current : undefined);
    setDecision(undefined);
    setError("");
    return true;
  }

  function closeLoss() {
    setLoss("closed");
    setEditing(undefined);
    const path = peopleHref(id);
    void afterBack(() => {
      if (location.pathname + location.search === path) router.refresh();
      else router.replace(path);
    });
  }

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
          if (response.status === 403 && await onForbidden()) return;
          if (!response.ok) throw new Error();
          const result = await response.json();
          if (result.undo) invitedRows.remove(person, { text: t.withdrawn, undo: undo(result.undo) });
          setDecision(undefined);
          await refresh();
          return;
        }
        const code = action === "destroy" ? await deleteGroup(id, name)
          : await changeRole(id, person!.id, action, replacement);
        if (typeof code === "string") {
          if (code === "forbidden" && action !== "leave" && await onForbidden()) return;
          setError(code === "last_admin" ? t.handover : code === "conflict" ? t.conflict : t.failed);
          await refresh();
          return;
        }
        const next = destination(action, !!person?.self, href, code.undo);
        if (next) {
          closeForLink(() => setDecision(undefined));
          router.replace(next);
        } else {
          if (action === "remove") memberRows.remove(person!, { text: t.removed(person!.name || person!.email || ""), undo: undo(code.undo) });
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

  const asked = ({ id, invitation }: Row) => decision?.person?.id === id && decision.person.invitation === invitation;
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
        {types && <IconButton ref={renameButton} label={t.rename} icon={Pencil} onClick={() => setEditing("rename")} />}
      </div>
      {link && <div className={styles.linking}>
        <p>{labels.home.admin}</p>
        <Link className={controls.button} data-kind="primary" href="/?groups=1&link=1">{labels.home.link}</Link>
      </div>}
      {me && <ForYou key={JSON.stringify([id, me.id])} id={id} line={line} muted={muted} />}
      <div className={styles.sections}>
        <section>
          <PeopleHeading id={id} member={!!me} count={members.length} admin={!!types} />
          <List key={share} expanded={!!share} names={memberRows.names(p => [p.name, p.email].join(" "))}>{memberRows.render(person => (
            <>
              <div className={styles.person}>
                <Identity person={person} group={id} />
                {types && !person.email && <Button kind="quiet" onClick={() => select(person, "edit")}>{t.addEmail}</Button>}
                {types && !person.joined && person.email &&
                  <ShareInvitation group={id} email={person.email} name={name}
                    auto={share === person.id} />}
                {types && <PersonMenu person={person} select={action => select(person, action)} />}
              </div>
              {person.undo && <div className={styles.undoEmail}><EmailUndo id={person.undo} mine={person.self} /></div>}
              {asked(person) && decision?.action !== "leave" && question}
            </>
          ), styles.person)}</List>
          {types && <Invitations id={id} name={name} items={invited} rows={invitedRows.render} auto={share}
            menu={person => <PersonMenu person={person} select={action => select(person, action)} />}
            below={person => asked(person) && question} />}
          {creation && <NewGroupLink creation={creation} href={href + "/nuevo"} />}
          {error && !decision && <Feedback>{error}</Feedback>}
        </section>
        {types && <TypeList group={id} types={types} onForbidden={onForbidden} />}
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
      <SheetSlot>{editing ? <Editor lostAdmin={!!loss} onForbidden={onForbidden} key={typeof editing === "object" ? "edit:" + editing.id : editing} group={id} added={setShare} names={names} rename={editing === "rename" ? name : undefined}
        anchor={editing === "rename" ? renameButton : undefined}
        person={typeof editing === "object" ? editing : undefined}
        people={people.filter(p => p !== editing)}
        close={loss ? closeLoss : () => setEditing(undefined)} /> : loss === "open" &&
        <Sheet open title={name} kind="bottom" onClose={closeLoss}>
          <div className={styles.stack}>
            <Feedback>{t.lostAdmin}</Feedback>
            <Button onClick={closeLoss}>{labels.ui.close}</Button>
          </div>
        </Sheet>}</SheetSlot>
    </main>
  );
}
