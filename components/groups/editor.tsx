"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useText } from "../language";
import { Sheet } from "../ui/sheet";
import { Button } from "../ui/button";
import styles from "./groups.module.css";

type Props = {
  group?: string;
  person?: { id: string; name: string; email: string | null; admin: boolean };
  close: () => void;
};

export function Editor({ group, person, close }: Props) {
  const { t: { groups: t } } = useText();
  const router = useRouter();
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = !group ? t.create : !person ? t.add : remove ? t.confirm(person.name) : t.edit;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    try {
      const path = group ? "/" + group + "/people" + (person ? "/" + person.id : "") : "";
      const response = await fetch("/api/groups" + path, {
        method: remove ? "DELETE" : person ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), originalEmail: person?.email }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) router.refresh();
        setError(result.error || "failed");
        const field = result.error?.endsWith("Email") ? "email" : "name";
        form.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
      } else if (!group) {
        router.push("/g/" + result.id + "/admin");
        close();
      } else {
        router.refresh();
        close();
      }
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  function field(key: "name" | "email", label: string) {
    const message = key === "email"
      ? error === "invalidEmail" || error === "duplicateEmail" ? t[error] : ""
      : error === "missing" || error === "duplicateName" ? t[error] : "";
    return <label>{label}
      <input name={key} type={key === "email" ? "email" : "text"} defaultValue={person?.[key] ?? ""}
        readOnly={key === "email" && person?.admin} aria-invalid={!!message} aria-describedby={message ? key + "-error" : undefined} />
      {message && <small id={key + "-error"} role="alert">{message}</small>}
    </label>;
  }

  return (
    <Sheet open title={title} kind="bottom" onClose={close}>
      <form className={styles.stack} noValidate onSubmit={submit} onChange={() => setError("")}>
        <div hidden={remove}>
          {field("name", group ? t.name : t.groupName)}
          {group && field("email", t.email)}
        </div>
        {remove && <><h2>{title}</h2><p>{t.warning}</p></>}
        {error && !["missing", "duplicateName", "invalidEmail", "duplicateEmail"].includes(error) &&
          <p role="alert">{error === "conflict" ? t.conflict : t.failed}</p>}
        <Button type="submit" disabled={busy}>{remove ? t.remove : person ? t.save : title}</Button>
        {person && !person.admin && <Button kind="quiet" disabled={busy} onClick={() => {
          setError("");
          setRemove(!remove);
        }}>{remove ? t.cancel : t.remove}</Button>}
      </form>
    </Sheet>
  );
}

export function CreateGroup() {
  const [open, setOpen] = useState(false);
  const { t } = useText();
  return <>
    <Button kind="quiet" onClick={() => setOpen(true)}>{t.groups.create}</Button>
    {open && <Editor close={() => setOpen(false)} />}
  </>;
}
