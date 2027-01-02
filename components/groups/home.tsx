"use client";

import { Feedback, Retry } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { List } from "@/components/ui/list";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Copy, Mail, Users } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Avatar } from "../avatar";
import { Bell, InvitationShortcut, useInvitations } from "../bell/bell";
import { useCopy } from "../entry/use-copy";
import { useText } from "../language";
import { useDesktop } from "../group/phone-only";
import { Logo } from "../logo";
import { AccountMenu, type Viewer } from "../people/account-menu";
import { Button } from "../ui/button";
import { FlipNumber } from "../ui/flip-number";
import { useOverlayBack } from "../ui/track-back";
import { useRefresh } from "../ui/use-refresh";
import { CreateGroup } from "./editor";
import { Hero, pictures, Shown, type Shot } from "./hero";
import controls from "../ui/controls.module.css";
import { peopleHref } from "./panel";
import styles from "./home.module.css";

export type Choice = {
  id: string; name: string; admin: boolean; count: number;
  photos: Shot[]; activity: number[]; authors?: string[]; others?: string[];
};
type Candidate = { id: string; name: string; photo: string | null; count: number };
export type Unlinked = { id: string; name: string; count: number; people: Candidate[] };
type Panel = "help" | "link" | "new" | "decline" | Candidate;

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

export function nameList(names: string[], locale: string, more: (count: number) => string) {
  const shown = names.length > 3 ? [...names.slice(0, 2), more(names.length - 2)] : names;
  return new Intl.ListFormat(locale).format(shown);
}

function Step({ title, body, back, children }: { title: string; body: string; back: () => void; children: ReactNode }) {
  const { t } = useText();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  return <section className={styles.panel}>
    <button type="button" className={styles.back} onClick={back}><ArrowLeft aria-hidden />{t.groups.title}</button>
    <h2 ref={heading} tabIndex={-1}>{title}</h2>
    <p>{body}</p>
    {children}
  </section>;
}

export function Home({ viewer, person, groups, link, waiting, manage, creator, failed, notice }: {
  viewer: Viewer; person?: string; groups: Choice[]; link?: Unlinked; waiting?: string;
  manage?: { id: string; name: string }; creator: boolean; failed: boolean; notice?: ReactNode;
}) {
  const { t, locale } = useText();
  const copy = t.home;
  const inbox = useInvitations();
  const refresh = useRefresh();
  const clipboard = useCopy(viewer.email);
  const [panel, setPanel] = useState<Panel>();
  const [menu, showMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reachable, setReachable] = useState<boolean>();
  const visits = useSyncExternalStore(subscribe,
    () => groups.map(group => visit(person ?? "", group.id)).join(","), () => null);
  const invitation = !groups.length && !link ? inbox?.invitations[0] : undefined;

  const inviter = invitation?.by.trim().split(/\s+/)[0] ?? "";

  function go(next?: Panel) {
    setError("");
    setReachable(undefined);
    setPanel(next);
  }
  function back() {
    if (!busy) go(typeof panel === "object" || panel === "new" ? "link" : undefined);
  }
  useOverlayBack(back, panel !== undefined);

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
      setError(code === "duplicateEmail" ? t.person.taken : t.saveFailed);
    } catch {
      setError(t.saveFailed);
    }
    setBusy(false);
  }

  async function check() {
    if (inbox) return inbox.show();
    setBusy(true);
    setReachable(undefined);
    setReachable(await refresh());
    setBusy(false);
  }

  const alert = error && <Feedback>{error}</Feedback>;
  const create = creator && <CreateGroup className={styles.secondary} names={groups.map(group => group.name)} />;

  function step() {
    if (panel === "help") return <Step key="help" title={copy.request} body={copy.send} back={back}>
      <Button onClick={async () => { if (!await clipboard.copy()) showMenu(true); }}>
        {clipboard.result === "copied" ? t.copied : t.copy}
        {clipboard.result === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
      </Button>
      {reachable === false ? <Retry quiet retry={check} /> :
        <Button kind="quiet" className={styles.secondary} disabled={busy} onClick={check}>{copy.check}</Button>}
      <p role="status">{clipboard.result === "failed" ? t.copyError : reachable && t.groups.noNotices}</p>
    </Step>;
    if (panel === "decline" && invitation) return <Step key="decline" title={copy.declining} body={copy.again(inviter, invitation.group)} back={back}>
      <Button onClick={back}>{copy.keep}<ArrowLeft aria-hidden /></Button>
      <Button kind="quiet" className={styles.secondary} disabled={inbox?.busy}
        onClick={() => { go(); inbox?.answer(invitation.id, "decline"); }}>{copy.refuse}</Button>
    </Step>;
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
    if (panel === "new") return <Step key="new" title={copy.join(link.name)} body={copy.seen} back={back}>
      <form noValidate onChange={() => setError("")} onSubmit={event => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name")).trim();
        if (!name) return setError(t.person.missing);
        if (link.people.some(person => person.name.toLowerCase() === name.toLowerCase())) return setError(copy.taken);
        join(link, name);
      }}>
        <label className={styles.field}>{copy.name}
          <input className={field.field} name="name" defaultValue={viewer.name.slice(0, 40)} maxLength={40} required autoComplete="name" aria-invalid={!!error} /></label>
        <Feedback reserve>{error}</Feedback>
        <Button type="submit" busyLabel={busy ? t.camera.saving : undefined}>{copy.link}</Button>
      </form>
    </Step>;
    if (typeof panel === "object") return <Step key={panel.id} title={copy.sure(panel.name)}
      body={copy.result(panel.count, panel.name, link.name)} back={back}>
      {alert}
      <Button busyLabel={busy ? t.camera.saving : undefined} onClick={() => join(link, panel.name, panel)}>{copy.yes(panel.name)}<Check aria-hidden /></Button>
      <Button kind="quiet" className={styles.secondary} disabled={busy} onClick={back}>{copy.another}</Button>
    </Step>;
  }

  function content() {
    if (link) return <Hero count={link.count} caption={copy.total} tag={copy.created} title={link.name} body={copy.find}>
      <Button onClick={() => go("link")}>{copy.link}<ArrowRight aria-hidden /></Button>
      <Link className={styles.secondary} href={"/?manage=" + link.id}>{t.groups.manage}</Link>
      {create}
      <InvitationShortcut />
    </Hero>;
    if (invitation) return <Hero count={invitation.count || 1} caption={invitation.count ? copy.before : copy.example}
      tag={copy.from(inviter)} title={invitation.group}
      body={invitation.count ? t.groups.history(invitation.count) : copy.come}>
      {inbox?.error && <Feedback>{inbox.error === "inactive" ? t.groups.inactive : t.saveFailed}</Feedback>}
      <Button disabled={inbox?.busy} onClick={() => inbox?.answer(invitation.id, "accept")}>{copy.accept}</Button>
      <Button kind="quiet" className={styles.secondary} disabled={inbox?.busy} onClick={() => go("decline")}>{copy.decline}</Button>
      {create}
    </Hero>;
    if (!groups.length) return <Hero count={1} caption={copy.example} tag={copy.first} title={copy.who}
      body={waiting ? t.groups.askAdmin(waiting) : copy.ask}>
      <Button onClick={() => go("help")}>{copy.how}<Mail aria-hidden /></Button>
      {create}
    </Hero>;
    const extra = manage && <Link className={styles.secondary} href={"/?manage=" + manage.id}>{t.groups.manage} · {manage.name}</Link>;
    const [only] = choices;
    if (choices.length === 1) {
      const authors = [...new Set(only.authors?.filter((name, i) => name && only.activity[i] > only.last))];
      const others = only.others ?? [];
      const names = (list: string[]) => nameList(list, locale, copy.more);
      const news = t.groups.news(only.news, locale);
      const body = only.news ? authors.length ? copy.shared(names(authors), authors.length > 1, news) : news + "."
        : others.length ? copy.together(names(others), others.length > 1) : copy.alone;
      return <Hero photos={only.photos} count={only.count} caption={copy.mine} tag={copy.yours} title={only.name} body={body}>
        <Link className={controls.button} data-kind="primary" href={"/g/" + only.id}>{copy.enter}<ArrowRight aria-hidden /></Link>
        {only.admin && <Link className={styles.secondary} href={"/g/" + only.id + "/admin"}>{t.groups.manage}</Link>}
        {extra}{create}
      </Hero>;
    }
    return <section className={styles.entries}>
      <small className={styles.label} aria-hidden>{copy.activity}<span>{copy.mineAll}</span></small>
      <List names={choices.map(group => group.name)} expanded>{choices.map(group => <div key={group.id} className={styles.entry}><Link data-press="" className={styles.enter} href={"/g/" + group.id}>
        <span className={styles.stack}>{pictures(group.photos, 2).map(picture =>
          <Shown key={picture.photo?.id ?? picture.type} picture={picture} />)}</span>
        <span className={styles.name}><strong>{group.name}</strong>
          <small>{group.news ? t.groups.news(group.news, locale) : copy.upToDate}</small></span>
        <FlipNumber value={group.count} tiles pad />
      </Link>
      <Link data-press="" className={styles.people} href={peopleHref(group.id)} aria-label={t.groups.people + " · " + group.name}>
        <Users aria-hidden />
      </Link></div>)}</List>
      {extra}{create}
    </section>;
  }

  const desktop = useDesktop();
  const times = (visits ?? "").split(",").map(Number);
  const choices = groups.map((group, i) => {
    const last = times[i] || 0;
    return { ...group, last, news: last ? group.activity.filter(time => time > last).length : 0 };
  }).sort((a, b) => b.last - a.last);
  const open = step();
  const camera = !desktop && !open && choices[0];
  return <main className={styles.home} data-linked-invitation={invitation && true} onAnimationEnd={event => {
    if (event.target === event.currentTarget) delete document.documentElement.dataset.toGroups;
  }}>
    <header>
      <Link href={camera ? "/g/" + encodeURIComponent(camera.id) : "/?groups=1"} aria-label={t.brand} className={styles.brand} onNavigate={event => {
        if (!open) return;
        event.preventDefault();
        if (!busy) go();
      }}><Logo size={desktop ? 26 : 28} />{desktop && t.brand}</Link>
      {inbox && <Bell />}
      <AccountMenu viewer={viewer} open={menu} show={showMenu} />
    </header>
    {failed && <Feedback>{t.loginError}</Feedback>}
    {open || <div data-pending={(groups.length > 0 && visits === null) || undefined} className={styles.content}>
      <div className={styles.title}><h1>{t.groups.title}</h1>{notice}</div>
      {content()}
    </div>}
  </main>;
}
