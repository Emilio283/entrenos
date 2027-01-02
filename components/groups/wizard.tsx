"use client";

import Image from "next/image";
import Link from "next/link";
import { ReturnLink } from "../ui/return-link";
import { ArrowLeft, Camera, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { invitationDetails } from "@/app/g/[group]/admin/actions";
import type { Creation } from "@/lib/access";
import { shrink } from "@/lib/client/image";
import { groupPhotos } from "@/lib/domain/group-types";
import { addresses, GROUP_LIMIT } from "@/lib/domain/groups";
import { typePhoto } from "@/lib/photo-size";
import { Avatar } from "../avatar";
import { canGoBack } from "../gallery/back";
import { emailWarning, type Recipient } from "./email-warning";
import { useText } from "../language";
import { Feedback } from "../ui/feedback";
import field from "../ui/field.module.css";
import { LeavePage, useLeave } from "../ui/leave";
import { useArrival } from "../dashboard/travel";
import arrival from "../dashboard/travel.module.css";
import { List } from "../ui/list";
import { Button } from "../ui/button";
import { FlipNumber } from "../ui/flip-number";
import { IconButton } from "../ui/icon-button";
import { afterBack, closeForLink, refreshAfterLeaving, useOverlayBack } from "../ui/track-back";
import { useRefresh } from "../ui/use-refresh";
import { createdGroup } from "./created";
import { lostAdminRights, LossActions } from "./admin-loss";
import { groupPath, peopleHref } from "./panel";
import type { Row } from "./person-menu";
import styles from "./wizard.module.css";

export function NewGroupLink({ creation, href, className, current, close }: {
  creation: Creation; href: string; className?: string; current?: boolean; close?: () => void;
}) {
  const { t: { groups: t } } = useText();
  if (creation === "none") return null;
  if (creation === "full") return <div className={styles.limit} data-limit><FlipNumber value={GROUP_LIMIT} tiles pad />{t.groupLimit}</div>;
  return <ReturnLink focusKey={current === undefined ? href : "sidebar:" + href} data-press="" className={styles.create + " " + (className ?? "")} href={href} replace={!!close}
    aria-current={current ? "page" : undefined} onClick={close && (() => closeForLink(close))}><Plus aria-hidden />{t.create}</ReturnLink>;
}

function Frame({ title, step, back, busy, children, sample, finish, alone = false }: Finish & {
  alone?: boolean; title: string; step?: number; back: () => void; busy: boolean; children: ReactNode; sample?: string;
}) {
  const { t } = useText();
  const leave = useLeave();
  const router = useRouter();
  const previous = () => leave(step === 2 ? back : () => finish(back), step === 2);
  useOverlayBack(previous, !!sample || busy || step === 2);
  useEffect(() => {
    if (!sample && !busy && step !== 2) return;
    function navigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.altKey || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin ||
        link.href === location.href) return;
      event.preventDefault();
      event.stopPropagation();
      const path = link.pathname + link.search + link.hash;
      leave(() => finish(() => router.replace(path)));
    }
    window.addEventListener("click", navigate, true);
    return () => window.removeEventListener("click", navigate, true);
  }, [busy, finish, leave, router, sample, step]);
  // Inside a group its frame moves the page.
  const page = useArrival<HTMLElement>("", alone);
  return <section ref={page} className={styles.wizard + " " + arrival.page} data-leave={sample} data-hold={busy} data-draft={!!sample || busy || undefined}>
    <header>
      <IconButton data-editor-back="" icon={ArrowLeft} label={t.back} disabled={busy} onClick={previous} />
      <h1>{title}</h1>{step && <small>{step} / 2</small>}
    </header>
    {children}
  </section>;
}

function useEmails(people: Recipient[], left: number) {
  const { t: { groups: t } } = useText();
  const [value, setValue] = useState("");
  const list = addresses(value);
  const warning = list.length > left ? t.inviteLimit : emailWarning(list, people, t);
  return { value, setValue, list, warning, hint: left <= 0 ? t.inviteLimit : "" };
}

function Emails({ label, fields: { value, setValue, warning, hint }, error, info, clear }: {
  label: string; fields: ReturnType<typeof useEmails>; error: string; info?: string; clear: () => void;
}) {
  const message = warning || error;
  return <>
    <label>{label}
      <textarea className={field.field} autoFocus rows={4} value={value} inputMode="email" autoCapitalize="none" spellCheck={false}
        placeholder="teo@example.test, mora@example.test" aria-invalid={!!message} aria-describedby="invite-status"
        onChange={event => { clear(); setValue(event.target.value); }} />
    </label>
    {message ? <Feedback id="invite-status" className={styles.quota}>{message}</Feedback> :
      <div id="invite-status" role="status" className={styles.quota}>{hint || info}</div>}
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
  const [exit, setExit] = useState<() => void>();
  const shown = useRef(true);
  useLayoutEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      setExit(undefined);
      renew(value => value + 1);
    };
  }, []);
  useLayoutEffect(() => {
    if (exit) void afterBack(exit);
  }, [exit]);
  const finish = useCallback((action: () => void) => {
    if (!shown.current) return false;
    setExit(() => action);
    return true;
  }, []);
  return { key, finish, exit };
}

async function findGroup(name: string): Promise<string | undefined> {
  const response = await fetch("/api/groups");
  if (!response.ok) return;
  const { groups }: { groups: { id: string; name: string }[] } = await response.json();
  return groups.find(group => group.name.toLowerCase() === name.toLowerCase())?.id;
}

type Finish = { finish: (action: () => void) => boolean };
type Creating = { names: string[]; email: string; left: number; home: string };

export function CreateGroup(props: Creating) {
  const { key, finish, exit } = useFresh();
  return exit ? null : <LeavePage key={key}><CreateForm finish={finish} {...props} /></LeavePage>;
}

function CreateForm({ names, email, left, home, finish }: Creating & Finish) {
  const { t: { groups: t, camera } } = useText();
  const router = useRouter();
  const refresh = useRefresh();
  const [second, setSecond] = useState<boolean>();
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<string>(groupPhotos[0]);
  const [own, setOwn] = useState<{ url: string; file: Blob }>();
  const [custom, setCustom] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fields = useEmails([{ email }], left);
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const unanswered = useRef("");
  useEffect(() => () => { if (own) URL.revokeObjectURL(own.url); }, [own]);

  function back() {
    if (second) { setError(""); setSecond(false); }
    else if (canGoBack(window)) router.back();
    else router.replace(home);
  }

  async function choose(source?: File) {
    if (!source || reading) return;
    setReading(true);
    try {
      const file = await shrink(source, typePhoto);
      setOwn({ url: URL.createObjectURL(file), file });
      setCustom(true);
      setInvalid(false);
    } catch {
      setInvalid(true);
    } finally {
      setReading(false);
    }
  }

  const title = name.trim();
  const duplicate = names.some(other => other.toLowerCase() === title.toLowerCase());
  const problem = invalid ? t.otherPhoto : duplicate ? t.duplicateName : error;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || reading || !title || duplicate || invalid) return;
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
      const destination = "/g/" + encodeURIComponent(id);
      if (!finish(() => {
        createdGroup(id);
        router.replace(destination);
        refreshAfterLeaving(destination, refresh);
      })) router.refresh();
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const sample = [name, fields.value].filter(Boolean).join(" · ") ||
    (custom || preset !== groupPhotos[0] ? t.groupPhoto : undefined);
  return <Frame alone={!home.startsWith("/g/")} sample={sample} finish={finish} title={second ? t.add : t.createTitle} step={second ? 2 : 1} back={back} busy={busy || reading}>
    <form key={second ? "people" : "name"} data-second={second} noValidate onSubmit={submit}>
      {second ? <>
        <Identity name={title} photo={custom && own ? own.url : `/tipos/${preset}.jpg`} />
        <Emails label={t.optional} fields={fields} error={error} clear={() => setError("")} />
      </> : <>
        <fieldset disabled={reading} className={styles.picker}>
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
          <input className={field.field} autoFocus maxLength={40} autoComplete="off" value={name} aria-invalid={!!problem} aria-describedby="name-status"
            onChange={event => { setError(""); setName(event.target.value); }} />
        </label>
        <Feedback reserve id="name-status" className={styles.problem}>{problem}</Feedback>
      </>}
      <Button type="submit" busyLabel={busy ? camera.saving : undefined} disabled={reading || !title || duplicate || invalid || (second && !!fields.warning)}>
        {second ? t.createTitle : t.next}
      </Button>
    </form>
  </Frame>;
}

type Adding = {
  id: string; member: boolean; name: string; photo: string | null; people: Recipient[]; missing: Pick<Row, "id" | "name" | "photo" | "count">[]; left: number;
};

export function AddPeople(props: Adding) {
  const { key, finish, exit } = useFresh();
  return exit ? null : <LeavePage key={key}><AddForm finish={finish} {...props} /></LeavePage>;
}

function AddForm({ id, member, name, photo, people, missing, left, finish }: Adding & Finish) {
  const { t: { groups: t } } = useText();
  const router = useRouter();
  const refresh = useRefresh();
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, describe] = useState<{ key: string; text: string }>();
  const fields = useEmails(people, left);
  const key = lost || fields.warning ? "" : fields.list.join(" ");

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
      if (response.ok) {
        if (!finish(() => back(true))) router.refresh();
        return;
      }
      if (response.status === 403 && await lostAdminRights(id)) {
        setLost(true);
        // The admin page behind this one is kept, and would come back with its tools, by Cerrar or by the browser's Back.
        refreshAfterLeaving(location.pathname, refresh);
        setBusy(false);
        return;
      }
      const { error: code } = await response.json();
      setError(code === "inviteLimit" ? t.inviteLimit : code === "duplicateEmail" ? t.alreadyIn : t.failed);
    } catch {
      setError(t.failed);
    }
    setBusy(false);
  }

  if (lost) {
    const close = () => router.replace(peopleHref(id));
    return <Frame title={t.add} back={close} busy={false} finish={finish}>
      <Identity name={name} photo={photo} />
      <label>{t.gmail}<textarea className={field.field} rows={4} value={fields.value} readOnly /></label>
      <LossActions close={() => finish(close)} />
    </Frame>;
  }

  return <Frame title={t.add} back={back} busy={busy} sample={fields.value || undefined} finish={finish}>
    <form noValidate onSubmit={submit}>
      <Identity name={name} photo={photo} />
      {missing.length > 0 && <>
        <h3>{t.already}</h3>
        <List names={missing.map(p => p.name)}>{missing.map(person => <Link key={person.id} className={styles.candidate} replace
          href={groupPath(id, member, "edit", person.id)}>
          <Avatar person={person} size={40} /><span>{person.name}</span><small>{t.workouts(person.count ?? 0)}</small>
        </Link>)}</List>
      </>}
      <Emails label={t.gmail} fields={fields} error={error} info={info?.key === key ? info.text : ""} clear={() => setError("")} />
      <Button type="submit" busyLabel={busy ? t.inviting : undefined} disabled={!key}>{t.submit}</Button>
    </form>
  </Frame>;
}
