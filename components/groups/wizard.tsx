"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Camera, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { invitationDetails } from "@/app/g/[group]/admin/actions";
import type { Creation } from "@/lib/access";
import { shrink } from "@/lib/client/image";
import { groupPhotos } from "@/lib/domain/group-types";
import { addresses, GROUP_LIMIT, validEmail } from "@/lib/domain/groups";
import { typePhoto } from "@/lib/photo-size";
import { Avatar } from "../avatar";
import { canGoBack } from "../gallery/back";
import { useText } from "../language";
import { Button } from "../ui/button";
import { FlipNumber } from "../ui/flip-number";
import { IconButton } from "../ui/icon-button";
import { closeForLink, refreshAfterLeaving, useOverlayBack } from "../ui/track-back";
import { groupPath } from "./panel";
import type { Row } from "./person-menu";
import styles from "./wizard.module.css";

export function NewGroupLink({ creation, href, className, current, close }: {
  creation: Creation; href: string; className?: string; current?: boolean; close?: () => void;
}) {
  const { t: { groups: t } } = useText();
  if (creation === "none") return null;
  if (creation === "full") return <div className={styles.limit} data-limit><FlipNumber value={GROUP_LIMIT} tiles pad />{t.groupLimit}</div>;
  return <Link data-press="" className={styles.create + " " + (className ?? "")} href={href} replace={!!close}
    aria-current={current ? "page" : undefined} onClick={close && (() => closeForLink(close))}><Plus aria-hidden />{t.create}</Link>;
}

function Frame({ title, step, back, busy, children }: {
  title: string; step?: number; back: () => void; busy: boolean; children: ReactNode;
}) {
  const { t } = useText();
  return <section className={styles.wizard} onKeyDown={event => {
    if (event.key === "Escape" && !busy && !event.nativeEvent.isComposing) back();
  }}>
    <header>
      <IconButton icon={ArrowLeft} label={t.back} disabled={busy} onClick={back} />
      <h1>{title}</h1>{step && <small>{step} / 2</small>}
    </header>
    {children}
  </section>;
}

function useEmails(emails: string[], left: number) {
  const { t: { groups: t } } = useText();
  const [value, setValue] = useState("");
  const list = addresses(value);
  const bad = list.find(address => !validEmail(address));
  const warning = list.length > left ? t.inviteLimit : bad ? t.check(bad)
    : list.some(address => emails.includes(address)) ? t.alreadyIn : "";
  return { value, setValue, list, warning, hint: left <= 0 ? t.inviteLimit : "" };
}

function Emails({ label, fields: { value, setValue, warning, hint }, error, info, clear }: {
  label: string; fields: ReturnType<typeof useEmails>; error: string; info?: string; clear: () => void;
}) {
  const message = warning || error;
  return <>
    <label>{label}
      <textarea autoFocus rows={4} value={value} inputMode="email" autoCapitalize="none" spellCheck={false}
        placeholder="teo@example.test, mora@example.test" aria-invalid={!!message} aria-describedby="invite-status"
        onChange={event => { clear(); setValue(event.target.value); }} />
    </label>
    <p id="invite-status" role="status" className={styles.quota} data-hint={!message || undefined}>{message || hint || info}</p>
  </>;
}

function Identity({ name, photo }: { name: string; photo: string | null }) {
  return <div className={styles.identity}>
    {photo ? <Image unoptimized src={photo} alt="" width={64} height={64} /> : <Avatar person={{ name, photo }} size={64} />}
    <h2>{name}</h2>
  </div>;
}

// Next keeps a page in memory after leaving it: a finished form has to start again when it is opened next.
function useFresh() {
  const [key, renew] = useState(0);
  const shown = useRef(true);
  const done = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      if (!done.current) return;
      done.current = false;
      renew(value => value + 1);
    };
  }, []);
  const finish = useCallback(() => {
    if (shown.current) done.current = true;
    else renew(value => value + 1);
    return shown.current;
  }, []);
  return { key, finish };
}

async function findGroup(name: string): Promise<string | undefined> {
  const response = await fetch("/api/groups");
  if (!response.ok) return;
  const { groups }: { groups: { id: string; name: string }[] } = await response.json();
  return groups.find(group => group.name.toLowerCase() === name.toLowerCase())?.id;
}

type Finish = { finish: () => boolean };
type Creating = { names: string[]; email: string; left: number; home: string };

export function CreateGroup(props: Creating) {
  const { key, finish } = useFresh();
  return <CreateForm key={key} finish={finish} {...props} />;
}

function CreateForm({ names, email, left, home, finish }: Creating & Finish) {
  const { t: { groups: t } } = useText();
  const router = useRouter();
  const [second, setSecond] = useState(false);
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<string>(groupPhotos[0]);
  const [own, setOwn] = useState<{ url: string; file: Blob }>();
  const [custom, setCustom] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fields = useEmails([email], left);
  const input = useRef<HTMLInputElement>(null);
  const created = useRef<string>(undefined);
  const unanswered = useRef("");

  useOverlayBack(() => {
    const destination = created.current;
    if (destination) {
      setSecond(false);
      queueMicrotask(() => {
        router.replace(destination);
        refreshAfterLeaving(destination, router.refresh);
      });
    } else if (!busy) back();
  }, second);

  function back() {
    setError("");
    if (second) setSecond(false);
    else if (canGoBack(window)) router.back();
    else router.replace(home);
  }

  async function choose(source?: File) {
    if (!source) return;
    try {
      const file = await shrink(source, typePhoto);
      if (own) URL.revokeObjectURL(own.url);
      setOwn({ url: URL.createObjectURL(file), file });
      setCustom(true);
      setInvalid(false);
    } catch {
      setInvalid(true);
    }
  }

  const title = name.trim();
  const duplicate = names.some(other => other.toLowerCase() === title.toLowerCase());
  const problem = invalid ? t.otherPhoto : duplicate ? t.duplicateName : error;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !title || duplicate || invalid) return;
    if (!second) return setSecond(true);
    if (fields.warning) return;
    setBusy(true);
    setError("");
    try {
      const emails = fields.list.join(" ");
      let body: FormData | string = JSON.stringify({ name: title, emails, photo: preset });
      if (custom && own) {
        body = new FormData();
        body.set("name", title);
        body.set("emails", emails);
        body.set("photo", own.file, "photo.jpg");
      }
      const repeated = unanswered.current === title;
      unanswered.current = title;
      const response = await fetch("/api/groups", { method: "POST", body });
      const result = await response.json();
      const code: string | undefined = result.error;
      // Saved the first time, but a new account has to confirm its name before it can go on.
      if (repeated && response.status === 401) return location.replace("/?groups=1");
      const id: string | undefined = repeated && code === "duplicateName" ? await findGroup(title) : result.id;
      unanswered.current = "";
      if (!id) {
        if (code === "duplicateName" || code === "invalidPhoto") setSecond(false);
        return setError(code === "duplicateName" || code === "groupLimit" || code === "inviteLimit" ? t[code] :
          code === "invalidPhoto" ? t.otherPhoto : t.failed);
      }
      if (!finish()) return router.refresh();
      created.current = "/g/" + encodeURIComponent(id);
      history.back();
    } catch {
      setError(t.failed);
    } finally {
      if (!created.current) setBusy(false);
    }
  }

  return <Frame title={second ? t.add : t.createTitle} step={second ? 2 : 1} back={back} busy={busy}>
    <form key={second ? "people" : "name"} data-second={second} noValidate onSubmit={submit} data-draft={!!name || !!own || !!fields.value || undefined}>
      {second ? <>
        <Identity name={title} photo={custom && own ? own.url : `/tipos/${preset}.jpg`} />
        <Emails label={t.optional} fields={fields} error={error} clear={() => setError("")} />
      </> : <>
        <fieldset className={styles.picker}>
          <legend>{t.groupPhoto}</legend>
          <div>
            {groupPhotos.map((photo, i) => <button type="button" key={photo} aria-label={t.groupPhotos[i]}
              aria-pressed={!custom && preset === photo} onClick={() => { setPreset(photo); setCustom(false); setInvalid(false); }}>
              <Image src={`/tipos/${photo}.jpg`} alt="" width={120} height={120} />
            </button>)}
            <button type="button" aria-label={t.otherPhotoLabel} aria-pressed={custom} onClick={() => input.current?.click()}>
              {own && <Image unoptimized src={own.url} alt="" width={120} height={120} />}
              <Camera aria-hidden data-over={!!own || undefined} />
            </button>
            <input hidden ref={input} type="file" accept="image/*" onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void choose(file);
            }} />
          </div>
        </fieldset>
        <label>{t.groupName}
          <input autoFocus maxLength={40} autoComplete="off" value={name} aria-invalid={!!problem} aria-describedby="name-status"
            onChange={event => { setError(""); setName(event.target.value); }} />
        </label>
        <p id="name-status" role="status" className={styles.problem}>{problem}</p>
      </>}
      <Button type="submit" disabled={busy || !title || duplicate || invalid || (second && !!fields.warning)}>
        {second ? t.createTitle : t.next}
      </Button>
    </form>
  </Frame>;
}

type Adding = {
  id: string; member: boolean; name: string; photo: string | null; emails: string[]; missing: Pick<Row, "id" | "name" | "photo" | "count">[]; left: number;
};

export function AddPeople(props: Adding) {
  const { key, finish } = useFresh();
  return <AddForm key={key} finish={finish} {...props} />;
}

function AddForm({ id, member, name, photo, emails, missing, left, finish }: Adding & Finish) {
  const { t: { groups: t } } = useText();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, describe] = useState<{ key: string; text: string }>();
  const fields = useEmails(emails, left);
  const key = fields.warning ? "" : fields.list.join(" ");

  useEffect(() => {
    if (!key) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      const result = await invitationDetails(id, key).catch(() => undefined);
      if (active) describe({ key, text: result?.returning.map(p => t.returns(p.name, p.count)).join(" ") ?? "" });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [id, key, t]);

  function back(changed = false) {
    if (!canGoBack(window)) {
      router.replace(groupPath(id, member));
      if (changed) router.refresh();
      return;
    }
    if (changed) window.addEventListener("popstate", () => setTimeout(() => router.refresh()), { once: true });
    router.back();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !key) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/groups/" + encodeURIComponent(id) + "/people", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ emails: key }),
      });
      if (response.ok) return finish() ? back(true) : router.refresh();
      const { error: code } = await response.json();
      setError(code === "inviteLimit" ? t.inviteLimit : code === "duplicateEmail" ? t.alreadyIn : t.failed);
    } catch {
      setError(t.failed);
    }
    setBusy(false);
  }

  return <Frame title={t.add} back={back} busy={busy}>
    <form noValidate onSubmit={submit} data-draft={!!fields.value || undefined}>
      <Identity name={name} photo={photo} />
      {missing.length > 0 && <>
        <h3>{t.already}</h3>
        {missing.map(person => <Link key={person.id} className={styles.candidate} replace
          href={groupPath(id, member, "edit", person.id)}>
          <Avatar person={person} size={40} /><span>{person.name}</span><small>{t.workouts(person.count ?? 0)}</small>
        </Link>)}
      </>}
      <Emails label={t.gmail} fields={fields} error={error} info={info?.key === key ? info.text : ""} clear={() => setError("")} />
      <Button type="submit" disabled={busy || !key}>{t.submit}</Button>
    </form>
  </Frame>;
}
