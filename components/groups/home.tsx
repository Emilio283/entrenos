"use client";

import { Feedback } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { List } from "@/components/ui/list";
import Image from "next/image";
import { limitName } from "@/lib/text/limits";
import Link from "next/link";
import { ReturnLink } from "../ui/return-link";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Mail, Plus, Users } from "lucide-react";
import type { Creation } from "@/lib/access";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Avatar } from "../avatar";
import { useArrival } from "../dashboard/travel";
import arrival from "../dashboard/travel.module.css";
import { InvitationShortcut, useInvitations } from "../bell/bell";
import { useText } from "../language";
import { useDesktop } from "../group/phone-only";
import type { Viewer } from "../people/account-menu";
import { Button } from "../ui/button";
import { FlipNumber } from "../ui/flip-number";
import { IconButton } from "../ui/icon-button";
import { useOverlayBack } from "../ui/track-back";
import { HomeHeader } from "./home-header";
import { Hero, pictures, Shown, type Shot } from "./hero";
import { NewGroupLink } from "./wizard";
import controls from "../ui/controls.module.css";
import { peopleHref } from "./panel";
import styles from "./home.module.css";

export type Choice = {
  id: string; name: string; photo: string | null; count: number; started: boolean; alone: boolean; pending: number;
  photos: Shot[]; activity: number[];
};
type Candidate = { id: string; name: string; photo: string | null; count: number };
export type Unlinked = { id: string; name: string; count: number; people: Candidate[]; names: string[] };
type Panel = "link" | "new" | { invite: string; declining?: boolean } | Candidate;

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}

function visit(person: string, id: string) {
  try {
    return Number(localStorage.getItem("visit:" + person + ":" + id)) || 0;
  } catch {
    return 0;
  }
}

function Step({ title, body, label, back, leave, children }: {
  title: string; body: string; label?: string; back: () => void; leave?: () => void; children: ReactNode;
}) {
  const { t } = useText();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  return <section className={styles.panel}>
    {label ? <div className={styles.top}><IconButton icon={ArrowLeft} label={label} onClick={back} /><h2 ref={heading} tabIndex={-1}>{title}</h2></div> : <>
      <button type="button" className={styles.back} onClick={leave ?? back}><ArrowLeft aria-hidden />{t.groups.title}</button>
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
    </>}
    <p>{body}</p>
    {children}
  </section>;
}

export function Home({ viewer, person, groups, link, linking, waiting, manage, creation, failed, notice }: {
  viewer: Viewer; person?: string; groups: Choice[]; link?: Unlinked; linking?: boolean; waiting?: string;
  manage?: { id: string; name: string }; creation: Creation; failed: boolean; notice?: ReactNode;
}) {
  const page = useArrival<HTMLElement>("/");
  const { t, locale } = useText();
  const copy = t.home;
  const inbox = useInvitations();
  const [panel, setPanel] = useState<Panel | undefined>(linking && link ? "link" : undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visits = useSyncExternalStore(subscribe,
    () => groups.map(group => visit(person ?? "", group.id)).join(","), () => null);
  const chosen = typeof panel === "object" && "invite" in panel ? panel : undefined;
  const invitation = chosen ? inbox?.invitations.find(item => item.id === chosen.invite)
    : !groups.length && !link ? inbox?.invitations[0] : undefined;

  const first = (name = "") => name.trim().split(/\s+/)[0];
  const inviter = first(invitation?.by);

  function go(next?: Panel) {
    setError("");
    setPanel(next);
  }
  function back() {
    if (busy) return;
    if (chosen) go(chosen.declining && groups.length ? { invite: chosen.invite } : undefined);
    else go(typeof panel === "object" || panel === "new" ? "link" : undefined);
  }
  const leave = () => { if (!busy) go(); };
  useOverlayBack(back, panel !== undefined && (!chosen || !!invitation));

  async function join(group: Unlinked, name: string, candidate?: Candidate) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/groups/" + encodeURIComponent(group.id) + "/people" +
        (candidate ? "/" + encodeURIComponent(candidate.id) : ""), {
        method: candidate ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, originalEmail: candidate && null, email: viewer.email }),
      });
      if (response.ok) return location.replace("/");
      const { error: code } = await response.json();
      setError(code === "duplicateEmail" ? t.person.taken : code === "anotherGroup" ? copy.elsewhere(copy.missing) : t.saveFailed);
    } catch {
      setError(t.saveFailed);
    }
    setBusy(false);
  }

  const alert = error && <Feedback>{error}</Feedback>;
  const create = <NewGroupLink creation={creation} href="/nuevo" className={styles.secondary} />;

  function step() {
    if (chosen) return invitation && (chosen.declining
      ? <Step key="decline" title={copy.declining} body={copy.again(inviter, invitation.group)} label={t.back} back={back}>
        <Button onClick={back}>{t.back}<ArrowLeft aria-hidden /></Button>
        <Button kind="quiet" className={styles.secondary} disabled={inbox?.busy}
          onClick={() => { go(); inbox?.answer(invitation.id, "decline"); }}>{copy.decline}</Button>
      </Step>
      : <div className={styles.content}><h1>{t.groups.title}</h1>{offer()}</div>);
    if (!link) return;
    if (panel === "link") return <Step key="link" title={copy.which} body={copy.pick(link.name)} back={back}>
      <List names={link.people.map(p => p.name)} expanded>{link.people.map(candidate => <button type="button" key={candidate.id} className={styles.line} disabled={busy}
        onClick={() => go(candidate)}>
        <Avatar person={candidate} size={36} /><span>{candidate.name}</span>
        <small>{t.groups.workouts(candidate.count)}</small><ChevronRight aria-hidden />
      </button>)}</List>
      {alert}
      <Button kind="quiet" className={styles.secondary} disabled={busy} onClick={() => go("new")}>{copy.missing}</Button>
    </Step>;
    if (panel === "new") return <Step key="new" title={copy.join(link.name)} body={copy.seen} back={back} leave={leave}>
      <form noValidate onChange={() => setError("")} onSubmit={event => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name")).trim();
        if (!name) return setError(t.person.missing);
        if (link.names.some(taken => taken.toLowerCase() === name.toLowerCase())) return setError(copy.taken);
        join(link, name);
      }}>
        <label className={styles.field}>{copy.name}
          <input className={field.field} name="name" defaultValue={limitName(viewer.name)} maxLength={40} required autoComplete="name" aria-invalid={!!error} /></label>
        <Feedback reserve>{error}</Feedback>
        <Button type="submit" busyLabel={busy ? t.camera.saving : undefined}>{copy.link}</Button>
      </form>
    </Step>;
    if (typeof panel === "object" && "name" in panel) return <Step key={panel.id} title={copy.sure(panel.name)}
      body={copy.result(panel.count, panel.name, link.name)} back={back} leave={leave}>
      {alert}
      <Button busyLabel={busy ? t.camera.saving : undefined} onClick={() => join(link, panel.name, panel)}>{copy.yes(panel.name)}<Check aria-hidden /></Button>
      <Button kind="quiet" className={styles.secondary} disabled={busy} onClick={back}>{copy.another}</Button>
    </Step>;
  }

  const unanswered = inbox?.error && <Feedback>{inbox.error === "inactive" ? t.groups.inactive : t.saveFailed}</Feedback>;

  function offer() {
    return invitation && <Hero count={invitation.total} caption={copy.total} tag={copy.from(inviter)} title={invitation.group}
      body={invitation.count ? t.groups.history(invitation.count) : undefined}>
      <Button disabled={inbox?.busy} onClick={() => inbox?.answer(invitation.id, "accept")}>{copy.accept}<ArrowRight aria-hidden /></Button>
      <div className={styles.choice}>
        <Button kind="quiet" disabled={inbox?.busy} onClick={() => go({ invite: invitation.id, declining: true })}>{copy.decline}</Button>
        {creation === "open" && <ReturnLink href="/nuevo"><Plus aria-hidden />{t.groups.createTitle}</ReturnLink>}
      </div>
      {unanswered}
    </Hero>;
  }

  function content() {
    if (link) return <Hero count={link.count} caption={copy.total} tag={copy.created} title={link.name} body={copy.find}>
      <Button onClick={() => go("link")}>{copy.link}<ArrowRight aria-hidden /></Button>
      <Link className={styles.secondary} href={"/?manage=" + link.id}>{t.groups.manage}</Link>
      {create}
      <InvitationShortcut />
    </Hero>;
    if (invitation) return offer();
    if (!groups.length) return <Hero by="Mora" count={1} caption={t.groups.firstOf} title={copy.who} body={waiting && t.groups.askAdmin(waiting)}>
      {creation === "open" ? <ReturnLink className={controls.button} data-kind="primary" href="/nuevo">{t.groups.createTitle}<Plus aria-hidden /></ReturnLink> : create}
    </Hero>;
    const extra = manage && <Link className={styles.secondary} href={"/?manage=" + manage.id}>{t.groups.manage} · {manage.name}</Link>;
    const [only] = choices;
    const summary = (group: typeof only) => group.news ? t.groups.news(group.news, locale)
      : group.pending ? t.groups.waiting(group.pending) : group.alone ? t.groups.just : copy.upToDate;
    const invites = inbox?.invitations.map(item => <button type="button" key={item.id} className={styles.notice} onClick={() => go({ invite: item.id })}>
      <Mail aria-hidden />{[copy.from(first(item.by)), item.group].join(" · ")}<ChevronRight aria-hidden />
    </button>);
    if (choices.length === 1) {
      return <>{invites}{unanswered}<Hero cover={only.started ? null : only.photo} photos={only.photos} count={only.count}
        caption={copy.mine} tag={copy.yours} title={only.name} body={summary(only)}>
        <Link className={controls.button} data-kind="primary" href={"/g/" + only.id}>{copy.enter}<ArrowRight aria-hidden /></Link>
        {extra}{create}
      </Hero></>;
    }
    return <>{invites}{unanswered}<section className={styles.entries}>
      <small className={styles.label} aria-hidden>{copy.activity}<span>{copy.mineAll}</span></small>
      <List page names={choices.map(group => group.name)} expanded>{choices.map(group => <div key={group.id} className={styles.entry}><Link data-press="" className={styles.enter} href={"/g/" + group.id}>
        <span className={styles.stack}>
          {(group.started || !group.photo) && pictures(group.photos, 2).slice(0, group.photo ? 1 : 2).map(picture =>
            <Shown key={picture.photo?.id ?? picture.type} picture={picture} />)}
          {group.photo && <Image unoptimized width={94} height={92} alt="" src={group.photo} />}
        </span>
        <span className={styles.name}><strong>{group.name}</strong>
          <small>{summary(group)}</small></span>
        <FlipNumber value={group.count} tiles pad />
      </Link>
      <Link data-press="" className={styles.people} href={peopleHref(group.id)} aria-label={t.groups.people + " · " + group.name}>
        <Users aria-hidden />
      </Link></div>)}</List>
      {extra}{create}
    </section></>;
  }

  const desktop = useDesktop();
  const times = (visits ?? "").split(",").map(Number);
  const choices = groups.map((group, i) => {
    const last = times[i] || 0;
    return { ...group, last, news: last ? group.activity.filter(time => time > last).length : 0 };
  }).sort((a, b) => b.last - a.last);
  const open = step();
  const camera = !desktop && !open && choices[0];
  return <main ref={page} className={desktop ? styles.home : styles.home + " " + arrival.page}
    data-linked-invitation={(!link && !!inbox?.invitations.length) || undefined}>
    <HomeHeader viewer={viewer} camera={camera ? camera.id : undefined} leave={open ? leave : undefined} />
    {failed && <Feedback>{t.loginError}</Feedback>}
    {open || <div data-pending={(groups.length > 0 && visits === null) || undefined} className={styles.content}>
      <div className={styles.title}><h1>{t.groups.title}</h1>{notice}</div>
      {content()}
    </div>}
  </main>;
}
