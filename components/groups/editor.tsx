"use client";

import field from "@/components/ui/field.module.css";
import { Feedback } from "@/components/ui/feedback";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { lostAnswer, sendSave } from "@/lib/client/workouts";
import { addresses, validEmail } from "@/lib/domain/groups";
import { useText } from "../language";
import { Sheet, useSheetClosing } from "../ui/sheet";
import { Button } from "../ui/button";
import styles from "./groups.module.css";

type Props = {
  group: string;
  names?: string[];
  rename?: string;
  added?: (id: string) => void;
  person?: { invitation?: string; joined?: boolean; id: string; name: string; email: string | null };
  people?: { email: string | null; invitation?: string }[];
  close: () => void;
};

export function Editor({ group, added, names = [], rename, person, people = [], close }: Props) {
  const { t: { groups: t, person: copy, camera } } = useText();
  const refresh = useRefresh();
  const closing = useSheetClosing();
  const feedback = useId();
  const initial = rename ?? person?.email ?? "";
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const title = rename ? t.name : person?.email === null ? t.addEmail : person?.invitation ? t.edit : t.email;
  const list = rename ? [] : addresses(value);
  const duplicate = names.some(n => n !== rename && n.toLowerCase() === value.trim().toLowerCase());
  function check(address: string) {
    const matches = people.filter(p => p.email?.toLowerCase() === address);
    if (matches.some(p => !p.invitation)) return t.duplicate(address);
    if (matches.length) return t.alreadyInvited(address);
    if (!validEmail(address)) return t.check(address);
  }
  const warning = rename ? duplicate && t.duplicateName : list.map(check).find(Boolean);
  const message = warning || error;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (closing || submitting.current || busy || warning) return;
    if (rename && !value.trim()) return setError(t.missing);
    if (person && list.length !== 1) return setError(t.invalidEmail);
    if (person?.invitation && list[0] === person.email) return close();
    submitting.current = true;
    setBusy(true);
    try {
      const path = "/" + group + (person ? "/people/" + person.id : "");
      const body = person?.invitation ? { id: person.invitation, action: "correct", email: list[0] } : person
        ? { name: person.name, originalEmail: person.email, email: list[0] }
        : { name: value, originalName: rename };
      const response = await sendSave(() => fetch(person?.invitation ? "/api/me/invitations" : "/api/groups" + path, {
        method: person?.invitation ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      }));
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) refresh();
        const code: string = result.error;
        setError(code === "anotherGroup" || code === "isAdmin" ? copy[code] :
          code === "duplicateEmail" ? copy.taken : code === "duplicateName" || code === "invalidEmail" ||
          code === "conflict" || code === "inviteLimit" ? t[code] : t.failed);
        return;
      }
      if (result.share) added?.(result.share);
      close();
      refresh();
    } catch (error) {
      setError(rename && lostAnswer(error) ? camera.uncertain : t.failed);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const fields = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const field = fields.current?.querySelector("input");
    field?.focus({ preventScroll: true });
    field?.select();
  }, []);

  const dirty = value !== initial;
  return <Sheet open title={title} kind="bottom" onClose={close}>
    <form ref={fields} data-draft={dirty || undefined} data-leave={dirty ? value.trim() || title : undefined} data-hold={busy} className={styles.stack} noValidate onSubmit={submit} onChange={() => setError("")}>
      <h2>{title}</h2>
      {person && !person.invitation && <strong>{person.name}</strong>}
      <input className={field.field} aria-describedby={feedback} type={person ? "email" : "text"} maxLength={person ? undefined : 40} value={value} aria-label={person ? title : t.groupName}
        placeholder={person ? undefined : t.groupName} autoCapitalize={person && "none"}
        aria-invalid={!!message} onChange={event => setValue(event.target.value)} />
      <Feedback reserve id={feedback}>{message}</Feedback>
      <Button type="submit" busyLabel={busy ? camera.saving : undefined} disabled={!!warning}>{rename || person?.email ? t.save : t.submit}</Button>
    </form>
  </Sheet>;
}
