"use client";

import { useState, type FormEvent } from "react";
import { IconButton } from "../ui/icon-button";
import { ArrowLeft, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { addresses, validEmail } from "@/lib/domain/groups";
import { useText } from "../language";
import { closeForLink, useOverlayBack } from "../ui/track-back";
import { canGoBack } from "../gallery/back";
import { Sheet } from "../ui/sheet";
import { Button } from "../ui/button";
import { useGroupUndo } from "./undo";
import styles from "./groups.module.css";

type Props = {
  page?: boolean;
  group?: string;
  names?: string[];
  rename?: string;
  person?: { id: string; name: string; email: string | null };
  emails?: string[];
  close: () => void;
};

export function NewGroup({ names, home }: { names: string[]; home: string }) {
  const router = useRouter();
  return <Editor page names={names} close={() => canGoBack(window) ? router.back() : router.replace(home)} />;
}

export function Editor({ page, group, names = [], rename, person, emails = [], close }: Props) {
  const { t: { groups: t, person: copy, back: backLabel } } = useText();
  const router = useRouter();
  const offer = useGroupUndo();
  const [name, setName] = useState(rename ?? "");
  const [second, setSecond] = useState(false);
  const [value, setValue] = useState(person?.email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const naming = !!rename || (!group && !second);
  const title = naming ? rename ? t.name : t.create : person ? t.email : t.add;
  const list = addresses(value);
  const duplicate = names.some(n => n !== rename && n.toLowerCase() === name.trim().toLowerCase());
  const problem = list.find(address => !validEmail(address) || emails.includes(address));
  const warning = naming ? duplicate && t.duplicateName : problem &&
    (emails.includes(problem) ? t.duplicate(problem) : t.check(problem));
  const message = warning || error;
  useOverlayBack(() => { if (!busy) back(); }, !!page && second);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || warning) return;
    if (naming && !name.trim()) return setError(t.missing);
    if (naming && !group) return setSecond(true);
    if ((group && !rename && !list.length) || (person && list.length !== 1)) return setError(t.invalidEmail);
    setBusy(true);
    try {
      const path = group ? "/" + group + (rename ? "" : "/people" + (person ? "/" + person.id : "")) : "";
      const body = person
        ? { name: person.name, originalEmail: person.email, email: list[0] }
        : { name, originalName: rename, emails: list.join(" ") };
      const response = await fetch("/api/groups" + path, {
        method: rename || person ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error === "duplicateName") setSecond(false);
        if (response.status === 409) router.refresh();
        const code: string = result.error;
        setError(code === "anotherGroup" || code === "isAdmin" ? copy[code] :
          code === "duplicateEmail" ? copy.taken : code === "duplicateName" || code === "invalidEmail" ||
          code === "conflict" ? t[code] : t.failed);
        return;
      }
      if (group) {
        if (result.undo) offer(result.undo);
        close();
        router.refresh();
      } else {
        if (!page) closeForLink(close);
        router.replace("/g/" + result.id + "/admin");
      }
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  function back() {
    if (!second) return close();
    setError("");
    setSecond(false);
  }

  const form = <form className={styles.stack} noValidate onSubmit={submit} onChange={() => setError("")}>
    {!page && <h2>{title}</h2>}
    {page && (naming ? <label htmlFor="group-name">{t.groupName}</label> :
      <><h2>{name}</h2><label htmlFor="group-emails">{t.optional}</label></>)}
    {person && <strong>{person.name}</strong>}
    {naming ? <input id={page ? "group-name" : undefined} autoFocus={page} maxLength={40} value={name} aria-label={t.groupName} placeholder={page ? undefined : t.groupName}
      aria-invalid={!!message} onChange={event => setName(event.target.value)} /> :
      <textarea id={page ? "group-emails" : undefined} autoFocus={page} rows={page ? 4 : 3} value={value}
        aria-label={page ? t.optional : title} autoCapitalize="none" spellCheck={false}
        aria-invalid={!!message} placeholder={page ? undefined : group ? t.paste : t.optional}
        onChange={event => setValue(event.target.value)} />}
    {message && <p role="alert">{message}</p>}
    <Button type="submit" disabled={busy || !!warning} aria-label={rename || person ? t.save : undefined}>
      {rename || person ? <Check aria-hidden /> : naming ? t.next : group ? t.submit : t.create}
    </Button>
  </form>;
  if (page) return <main className={styles.wizard} onKeyDown={event => {
    if (event.key === "Escape" && !busy && !event.nativeEvent.isComposing) back();
  }}>
    <header><IconButton icon={ArrowLeft} label={backLabel} disabled={busy} onClick={back} /><h1>{title}</h1></header>
    {form}
  </main>;
  return <Sheet open title={title} kind="bottom" onClose={back}>{form}</Sheet>;
}

export function CreateGroup({ names }: { names: string[] }) {
  const [open, setOpen] = useState(false);
  const { t } = useText();
  return <>
    <Button kind="quiet" onClick={() => setOpen(true)}>{t.groups.create}</Button>
    {open && <Editor names={names} close={() => setOpen(false)} />}
  </>;
}
