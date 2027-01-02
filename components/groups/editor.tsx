"use client";

import field from "@/components/ui/field.module.css";
import { Feedback } from "@/components/ui/feedback";
import { List } from "@/components/ui/list";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { IconButton } from "../ui/icon-button";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRefresh } from "@/components/ui/use-refresh";
import { invitationDetails } from "@/app/g/[group]/admin/actions";
import { addresses, validEmail } from "@/lib/domain/groups";
import { Avatar } from "../avatar";
import type { Row } from "./person-menu";
import { useText } from "../language";
import { LeaveButton, LeavePage, useLeave } from "../ui/leave";
import { afterBack, closeForLink, useOverlayBack } from "../ui/track-back";
import { canGoBack } from "../gallery/back";
import { Sheet, SheetSlot, useSheetClosing } from "../ui/sheet";
import { Button } from "../ui/button";
import styles from "./groups.module.css";

type Props = {
  page?: boolean;
  standalone?: (destination: string) => void;
  group?: string;
  people?: Row[];
  edit?: (person: Row) => void;
  names?: string[];
  rename?: string;
  added?: (id: string) => void;
  person?: { invitation?: string; joined?: boolean; id: string; name: string; email: string | null };
  emails?: string[];
  close: () => void;
};

export function NewGroup({ names, home }: { names: string[]; home: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  useLayoutEffect(() => () => setLeaving(false), []);
  function exit(destination?: string) {
    setLeaving(true);
    void afterBack(() => {
      if (destination) router.replace(destination);
      else if (canGoBack(window)) router.back();
      else router.replace(home);
    });
  }
  if (leaving) return null;
  return <LeavePage><Editor page standalone={exit} names={names} close={() => exit()} /></LeavePage>;
}

export function additions(value: string, emails: string[]) {
  const all = addresses(value);
  return { fresh: all.filter(a => !emails.includes(a)), duplicates: all.filter(a => emails.includes(a)) };
}

export function Editor({ page, standalone, group, added, people = [], edit, names = [], rename, person, emails = [], close }: Props) {
  const { t: { groups: t, camera, person: copy, back: backLabel } } = useText();
  const refresh = useRefresh();
  const closing = useSheetClosing();
  const router = useRouter();
  const feedback = useId();
  const [name, setName] = useState(rename ?? "");
  const [second, setSecond] = useState(false);
  const [value, setValue] = useState(person?.email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const naming = !!rename || (!group && !second);
  const title = naming ? rename ? t.name : t.create : person?.email === null ? t.addEmail : person?.invitation ? t.edit : person ? t.email : t.add;
  const { fresh, duplicates } = additions(value, emails);
  const list = person ? addresses(value) : fresh;
  const adding = !!group && !rename && !person;
  const missing = adding ? people.filter(p => !p.email) : [];
  const timer = useRef<number>(undefined);
  const lookup = useRef<Promise<unknown>>(undefined);
  const [details, describe] = useState<{ key: string; text: string }>();
  const key = !closing && adding && fresh.every(validEmail) ? fresh.join(" ") : "";
  useLayoutEffect(() => {
    if (!key || !group || busy) return;
    let active = true;
    timer.current = window.setTimeout(async () => {
      try {
        const pending = invitationDetails(group, key);
        lookup.current = pending;
        const result = await pending;
        const text = [...result.returning.map(p => t.returns(p.name, p.count)), result.known && t.notify].filter(Boolean).join(" ");
        if (active) describe({ key, text });
      } catch {
        if (active) describe({ key, text: "" });
      }
    }, 350);
    return () => { active = false; clearTimeout(timer.current); };
  }, [key, group, t, busy]);
  const info = [...duplicates.map(t.duplicate), details?.key === key && details.text].filter(Boolean).join(" ");
  const duplicate = names.some(n => n !== rename && n.toLowerCase() === name.trim().toLowerCase());
  const problem = list.find(address => !validEmail(address) || emails.includes(address));
  const warning = naming ? duplicate && t.duplicateName : problem &&
    (emails.includes(problem) ? t.duplicate(problem) : t.check(problem));
  const message = warning || error;
  const leave = useLeave();
  const dirty = name !== (rename ?? "") || value !== (person?.email ?? "");
  useEffect(() => {
    if (!standalone || !dirty) return;
    function navigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin ||
        link.href === location.href) return;
      event.preventDefault();
      event.stopPropagation();
      leave(() => standalone!(link.pathname + link.search + link.hash));
    }
    window.addEventListener("click", navigate, true);
    return () => window.removeEventListener("click", navigate, true);
  }, [standalone, dirty, leave]);
  const created = useRef<string>(undefined);
  useOverlayBack(() => {
    const destination = created.current;
    if (destination) {
      created.current = undefined;
      if (standalone) return standalone(destination);
      close();
      queueMicrotask(() => router.replace(destination));
    } else if (!busy) back();
  }, !!page && (second || (!!standalone && dirty)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (closing || submitting.current || busy || warning) return;
    if (naming && !name.trim()) return setError(t.missing);
    if (naming && !group) return setSecond(true);
    if ((group && !rename && !list.length) || (person && list.length !== 1)) return setError(t.invalidEmail);
    if (person?.invitation && list[0] === person.email) return close();
    clearTimeout(timer.current);
    submitting.current = true;
    setBusy(true);
    try {
      await lookup.current?.catch(() => undefined);
      const path = group ? "/" + group + (rename ? "" : "/people" + (person ? "/" + person.id : "")) : "";
      const body = person?.invitation ? { id: person.invitation, action: "correct", email: list[0] } : person
        ? { name: person.name, originalEmail: person.email, email: list[0] }
        : { name, originalName: rename, emails: list.join(" ") };
      const response = await fetch(person?.invitation ? "/api/me/invitations" : "/api/groups" + path, {
        method: rename || (person && !person.invitation) ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error === "duplicateName") setSecond(false);
        if (response.status === 409) refresh();
        const code: string = result.error;
        setError(code === "anotherGroup" || code === "isAdmin" ? copy[code] :
          code === "duplicateEmail" ? copy.taken : code === "duplicateName" || code === "invalidEmail" ||
          code === "conflict" ? t[code] : t.failed);
        return;
      }
      if (group) {
        if (result.share) added?.(result.share);
        close();
        refresh();
      } else {
        if (result.share) sessionStorage.setItem("share:" + result.id, result.share);
        const destination = "/g/" + encodeURIComponent(result.id) + "/admin";
        if (page && history.state?.overlay) {
          created.current = destination;
          history.back();
        } else {
          if (standalone) return standalone(destination);
          closeForLink(close);
          router.replace(destination);
        }
      }
    } catch {
      setError(t.failed);
    } finally {
      submitting.current = !!created.current;
      if (!created.current) setBusy(false);
    }
  }

  function back() {
    if (busy) return;
    if (!second) return page ? leave(close) : close();
    const previous = () => {
      setError("");
      setSecond(false);
    };
    if (page) leave(previous, true);
    else previous();
  }

  const fields = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const field = fields.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input:not([type=search]),textarea");
    field?.focus({ preventScroll: true });
    if (rename || person) field?.select();
  }, [rename, person, second]);
  const sample = [name, value].filter(Boolean).join(" · ").trim() || title;
  const form = <form ref={fields} key={second ? "emails" : "name"} data-second={second} data-draft={dirty || undefined} data-leave={dirty && (page || !second) ? sample : undefined}
    data-hold={busy} className={styles.stack} noValidate onSubmit={submit} onChange={() => setError("")}>
    {!page && <h2>{title}</h2>}
    {page && (naming ? <label htmlFor="group-name">{t.groupName}</label> :
      <><h2>{name}</h2><label htmlFor="group-emails">{t.optional}</label></>)}
    {edit && missing.length > 0 && <>
      <h3>{t.already}</h3>
      <List names={missing.map(p => p.name)}>{missing.map(member => <LeaveButton key={member.id} className={styles.candidate} kind="quiet"
        disabled={busy} onClick={() => edit(member)}>
        <Avatar person={member} size={40} />
        <span>{member.name}</span><small>{t.workouts(member.count ?? 0)}</small>
      </LeaveButton>)}</List>
    </>}
    {person && !person.invitation && <strong>{person.name}</strong>}
    {naming ? <input className={field.field} id={page ? "group-name" : undefined} autoFocus={page} maxLength={40} value={name} aria-label={t.groupName} placeholder={page ? undefined : t.groupName}
      aria-describedby={feedback} aria-invalid={!!message} onChange={event => setName(event.target.value)} /> :
      person ? <input className={field.field} type="email" value={value} aria-label={title} autoCapitalize="none"
        aria-describedby={feedback} aria-invalid={!!message} onChange={event => setValue(event.target.value)} /> :
      <textarea data-write-first={adding || undefined} className={field.field} id={page ? "group-emails" : undefined} autoFocus={page} rows={page || adding ? 4 : 3} value={value}
        aria-label={page ? t.optional : title} autoCapitalize="none" spellCheck={false}
        aria-describedby={feedback} aria-invalid={!!message} placeholder={page ? undefined : group ? t.paste : t.optional}
        onChange={event => setValue(event.target.value)} />}
    <Feedback reserve id={feedback}>{message || (adding && info && <small>{info}</small>)}</Feedback>
    <Button type="submit" busyLabel={busy ? adding ? t.inviting : camera.saving : undefined} disabled={!!warning || (adding && !fresh.length)}>
      {rename || person?.email ? t.save : naming ? t.next : group ? t.submit : t.create}
    </Button>
  </form>;
  if (page) return <main className={styles.wizard} onKeyDown={event => {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!event.repeat) back();
    }
  }}>
    <header><IconButton data-editor-back="" icon={ArrowLeft} label={backLabel} disabled={busy} onClick={back} /><h1>{title}</h1></header>
    {form}
  </main>;
  return <Sheet open title={title} kind="bottom" onClose={back}>{form}</Sheet>;
}

export function CreateGroup({ names, className }: { names: string[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useText();
  return <>
    <Button kind="quiet" className={className} onClick={() => setOpen(true)}>{t.groups.create}</Button>
    <SheetSlot>{open && <Editor names={names} close={() => setOpen(false)} />}</SheetSlot>
  </>;
}
