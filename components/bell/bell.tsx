"use client";

import { Feedback, Loading, Retry, Empty } from "@/components/ui/feedback";
import { EmailUndo } from "@/components/people/email-undo";
import { closeForLink, refreshAfterLeaving } from "@/components/ui/track-back";
import { useRefresh } from "@/components/ui/use-refresh";
import { usePathname, useRouter } from "next/navigation";
import { peopleHref } from "@/components/groups/panel";
import { ArrowLeft, Bell as BellIcon, ChevronRight, Eye } from "lucide-react";
import { createContext, useContext, type ReactNode, type RefObject, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useDesktop } from "../group/phone-only";
import { Avatar } from "@/components/avatar";
import { GroupProvider } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { PhotoViewer } from "@/components/viewer/photo-viewer";
import { WorkoutImage } from "@/components/post/workout-image";
import { typeName, typePicture } from "@/lib/domain/group-types";
import type { inbox, Notice } from "@/lib/domain/responses";
import styles from "./bell.module.css";
import { answerInvitation, checkInvitation } from "./answer";

type Inbox = ReturnType<typeof inbox>;

export function isArrival(previous: number | undefined, total: number, reading: boolean) {
  return !reading && previous !== undefined && total > previous;
}

export function when(at: string, locale: string, now = new Date()) {
  const date = new Date(at);
  const minutes = Math.max(0, Math.floor((+now - +date) / 60000));
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (!minutes) return relative.format(0, "second");
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  if (minutes < 2880) return relative.format(-1, "day");
  return date.toLocaleDateString(locale, { day: "numeric", month: "short" }).replace(/\.$/, "");
}

type Invitations = Inbox["invitations"];
type Pending = boolean | { id: string };

export function invitationStatus(items: Invitations, pending: Pending, navigating: boolean) {
  if (typeof pending === "boolean") return { items, busy: pending };
  if (navigating) return { items, busy: true };
  return { items: items.filter(i => i.id !== pending.id), busy: false };
}

type AnswerError = { ids: string[]; inactive: boolean };

export function invitationError(error: AnswerError | undefined, items: Invitations) {
  if (!error || items.length !== error.ids.length || items.some((item, i) => item.id !== error.ids[i])) return;
  return error.inactive ? "inactive" : "failed";
}

const Controls = createContext<{
  button: RefObject<HTMLButtonElement | null>; show: () => void; open: boolean;
  arrival: number; unread: number; dot: boolean; shortcut: ReactNode;
  linked: (id: string) => ReactNode;
  invitations: Invitations; busy: boolean; error?: "inactive" | "failed";
  answer: (id: string, action: Action) => void;
  feedback: (id?: string) => ReactNode;
  dashboardNotice: ReactNode;
} | null>(null);

export function useBellOpen() {
  return !!useContext(Controls)?.open;
}

export function BellGlyph({ arrival }: { arrival: number }) {
  const icon = useRef<SVGSVGElement>(null);
  const seen = useRef<number>(undefined);
  useLayoutEffect(() => () => { seen.current = undefined; }, []);
  useLayoutEffect(() => {
    const node = icon.current!;
    if (seen.current !== undefined && arrival > seen.current) node.classList.add(styles.ring);
    seen.current = arrival;
    return () => node.classList.remove(styles.ring);
  }, [arrival]);
  return <BellIcon ref={icon} key={arrival} aria-hidden size={22} strokeWidth={1.75}
    onAnimationEnd={event => event.currentTarget.classList.remove(styles.ring)} />;
}

export function Bell({ label, className = "" }: { label?: boolean; className?: string } = {}) {
  const controls = useContext(Controls);
  const { t, locale } = useText();
  const unread = controls?.unread ?? 0;
  const number = unread.toLocaleString(locale);
  return <div className={styles.anchor}>
    <button data-press="" type="button" ref={controls?.button} className={styles.bell + " " + className} aria-haspopup="dialog"
      aria-expanded={!!controls?.open} aria-label={unread ? t.responses.unread(number) : t.responses.bell}
      onClick={event => { event.currentTarget.focus(); controls?.show(); }}>
      <span className={styles.symbol}>
        <BellGlyph arrival={controls?.arrival ?? 0} />
        {controls?.dot ? <span className={styles.dot} /> : unread > 0 && <sup>{number}</sup>}
      </span>
      {label && <span data-label>{t.responses.bell}</span>}
    </button>
  </div>;
}

export function LinkedInvitation({ id }: { id: string }) {
  return useContext(Controls)?.linked(id) ?? null;
}

function MissingInvitation({ id, person, joined, reload }: {
  id: string; person: string; joined: (group: string, relinked?: boolean) => void; reload: () => Promise<Invitations | undefined>;
}) {
  const { t } = useText();
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<"failed" | "inactive">();
  const accepted = useEffectEvent(joined);
  const refresh = useEffectEvent(reload);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function check() {
      const result = await checkInvitation(id, "accept", person, signal);
      if (signal.aborted) return;
      if (result.group) return accepted(result.group, result.relinked);
      if (result.inactive) return setStatus("inactive");
      const items = await refresh();
      if (!items?.some(i => i.id === id)) throw new Error();
    }
    check().catch(() => { if (!signal.aborted) setStatus("failed"); });
    return () => controller.abort();
  }, [id, person, attempt]);
  if (status === "inactive") return <p>{t.groups.inactive}</p>;
  if (status === "failed") return <Retry quiet retry={() => { setStatus(undefined); retry(n => n + 1); }} />;
  return <Loading />;
}

export function useInvitations() {
  return useContext(Controls);
}

export function DashboardNotice() {
  return useContext(Controls)?.dashboardNotice ?? null;
}

export function InvitationShortcut() {
  return useContext(Controls)?.shortcut ?? null;
}

type Action = "accept" | "defer" | "decline";

function InviteRow({ item, inside, busy, answer }: {
  item: Invitations[number]; inside: boolean; busy: boolean; answer: (id: string, action: Action) => void;
}) {
  const { t: { groups: copy } } = useText();
  return <>
    <div className={styles.line}>
      <Avatar person={{ name: item.by, photo: null }} size={inside ? 32 : 40} />
      <div>{copy.invited(item.by.trim().split(/\s+/)[0])} <b>{item.group}</b>
        {item.count > 0 && <small>{copy.history(item.count)}</small>}
      </div>
    </div>
    <div className={styles.choices}>
      <Button kind="quiet" disabled={busy} onClick={() => answer(item.id, inside ? "decline" : "defer")}>
        {inside ? copy.decline : copy.later}
      </Button>
      <Button disabled={busy} onClick={() => answer(item.id, "accept")}>{copy.join}</Button>
    </div>
  </>;
}

export function BellProvider({ person, today, timeZone, initial, children }: {
  person: string; today: string; timeZone?: string; initial: Invitations; children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const refreshPage = useRefresh();
  const [items, setInvitations] = useState(initial);
  const [pending, setPending] = useState<Pending>(false);
  const [confirmed, setConfirmed] = useState<{ id: string; inactive: boolean }>();
  const [navigating, startNavigation] = useTransition();
  const { items: invitations, busy } = invitationStatus(items, pending, navigating);
  if (invitations !== items) {
    setInvitations(invitations);
    setPending(false);
  }
  const [failure, setError] = useState<AnswerError & {
    item: Invitations[number]; action: Action; linked: boolean; check?: "waiting" | "checked";
  }>();
  const missing = !!failure?.check && !invitations.some(i => i.id === failure.item.id);
  const error = failure?.check ? "failed" : invitationError(failure, invitations);
  useEffect(() => {
    if (!failure || failure.check) return;
    const timer = setTimeout(() => setError(undefined), 6000);
    return () => clearTimeout(timer);
  }, [failure]);
  const { t, locale } = useText();
  const copy = t.responses;
  const [newEntry, setNewEntry] = useState(false);
  const [count, setCount] = useState(0);
  const [list, setList] = useState<Inbox>();
  const [open, setOpen] = useState(false);
  const wide = useDesktop();
  const sidebar = wide && pathname.startsWith("/g/");
  const [selected, select] = useState<Notice>();
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [arrival, ring] = useState(0);
  const lastUnread = useRef<number>(undefined);
  const version = useRef(0);
  const load = useCallback(async (mark: boolean) => {
    const current = ++version.current;
    try {
      const response = await fetch("/api/me/bell", { method: mark ? "POST" : "GET" });
      if ((response.status === 403 || response.status === 401) && current === version.current) {
        setList(undefined);
        setInvitations([]);
        setError(undefined);
        setNewEntry(false);
        setCount(0);
        setOpen(false);
        if (mark && response.status === 401) await refreshPage({ keepDraft: true });
        return;
      }
      if (!response.ok) throw new Error();
      const data: Inbox & { newEntry?: boolean } = await response.json();
      if (current === version.current) {
        const items = data.invitations ?? [];
        setInvitations(mark ? items.map(i => ({ ...i, deferred: true })) : items);
        setNewEntry(!mark && !!data.newEntry);
        if (mark) setList(data);
        const total = (mark ? 0 : data.unread) + items.length;
        if (isArrival(lastUnread.current, total, mark || button.current?.getAttribute("aria-expanded") === "true")) ring(value => value + 1);
        lastUnread.current = total;
        setCount(mark ? 0 : data.unread);
        setFailed(false);
        return items;
      }
    } catch {
      if (current === version.current) {
        setList(undefined);
        setFailed(true);
      }
    }
  }, [refreshPage]);

  const unread = open ? 0 : count + invitations.length;
  const number = new Intl.NumberFormat(locale);
  const source = list?.groups.find(g => g.id === selected?.group);
  const me = source?.members.find(m => m.id === person);

  const detail = !!(source && selected && me);

  useLayoutEffect(() => {
    if (!open || detail || !notice.current) return;
    notice.current.focus({ preventScroll: true });
    notice.current = null;
  }, [open, detail]);

  function close() {
    ++version.current;
    setLoading(false);
    notice.current = null;
    select(undefined);
    setOpen(false);
    if (!failure?.check) setError(undefined);
    setList(undefined);
  }

  useEffect(() => {
    const panel = drawer.current;
    if (!detail || !panel) return;
    function back(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented || !(event.target instanceof Element)) return;
      if (!event.target.closest("dialog")?.querySelector("[data-inline]")) return;
      event.preventDefault();
      select(undefined);
    }
    panel.addEventListener("keydown", back, true);
    return () => panel.removeEventListener("keydown", back, true);
  }, [detail]);

  const showing = !open && invitations.some(i => !i.deferred);
  function show() {
    if (open) return close();
    if (busy) return;
    setOpen(true);
    if (!failure?.check) setError(undefined);
    setFailed(false);
    setLoading(true);
    const request = load(true);
    const current = version.current;
    void request.finally(() => {
      if (current === version.current) setLoading(false);
    });
  }

  function navigate(path: string) {
    if (open) {
      closeForLink(close);
      router.replace(path);
    } else router.push(path);
  }

  function joined(id: string, group: string, relinked?: boolean) {
    setConfirmed({ id, inactive: false });
    setError(undefined);
    const path = "/g/" + encodeURIComponent(group);
    if (relinked) return location.replace(path);
    setPending({ id });
    startNavigation(() => navigate(path));
    refreshAfterLeaving(path, router.refresh);
  }

  async function answer(id: string, action: Action, linked = false, refreshed?: Invitations) {
    const item = refreshed ? failure?.item : invitations.find(i => i.id === id);
    if (busy || !item) return;
    setPending(true);
    if (!refreshed) setError(undefined);
    ++version.current;
    try {
      const { group, relinked, inactive, pending } = await (refreshed ? checkInvitation : answerInvitation)(id, action, person);
      if (pending) {
        const current = refreshed ? [...refreshed, item] : invitations;
        if (refreshed) setInvitations(current);
        setError({ item, ids: current.map(i => i.id), inactive: false, action, linked });
        setPending(false);
        return;
      }
      if (inactive) {
        setConfirmed({ id, inactive: true });
        const remaining = refreshed ?? invitations.filter(i => i.id !== id);
        setInvitations(remaining);
        setError({ item, ids: remaining.map(i => i.id), inactive: true, action, linked });
        setPending(false);
        return;
      }
      if (action === "accept" && group) return joined(id, group, relinked);
      if (action === "defer") {
        setInvitations(items => items.map(i => i.id === id ? { ...i, deferred: true } : i));
        if (linked) router.replace("/?groups=1");
      } else {
        setInvitations(items => items.filter(i => i.id !== id));
        if (invitations.length === 1) close();
      }
    } catch {
      setError({ item, ids: (refreshed ?? invitations).map(i => i.id), inactive: false, action, linked,
        check: action === "accept" ? (refreshed ? "checked" : "waiting") : undefined });
    }
    setPending(false);
  }

  const recheck = useEffectEvent((current: Invitations) => {
    if (failure?.check === "waiting" && !current.some(i => i.id === failure.item.id))
      void answer(failure.item.id, "accept", failure.linked, current);
  });
  useEffect(() => {
    if (busy || (open && (loading || failure?.check !== "waiting"))) return;
    async function refresh() {
      if (document.hidden) return;
      const current = await load(false);
      if (current) recheck(current);
    }
    refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [open, busy, loading, load, pathname, failure?.check]);

  const retry = failure && <Retry quiet retry={() => answer(failure.item.id, failure.action, failure.linked, missing ? invitations : undefined)}>
    {missing && <b>{failure.item.group} · </b>}{t.saveFailed}
  </Retry>;
  function feedback(id?: string) {
    if (!failure || !error) return null;
    if (error === "inactive") return !id && <Feedback className={styles.withdrawn}>
      <b>{failure.item.group} · </b>{t.groups.inactive}
    </Feedback>;
    return (missing ? !id : failure.item.id === id) && retry;
  }

  const dot = !!invitations.length || newEntry;
  const arrow = <ChevronRight aria-hidden size={22} strokeWidth={1.75} />;
  const shortcut = !showing && invitations.length > 0 && <button data-press="" type="button" className={styles.shortcut} onClick={show}>
    {t.groups.invites(invitations.length)}{arrow}
  </button>;
  function linked(id: string) {
    const item = invitations.find(i => i.id === id);
    function absent() {
      if (failure?.item.id === id && (missing || error === "inactive")) return feedback();
      if (confirmed?.id === id) return confirmed.inactive ? <p>{t.groups.inactive}</p> : null;
      return <MissingInvitation key={id} id={id} person={person} reload={() => load(false)}
        joined={(group, relinked) => joined(id, group, relinked)} />;
    }
    return <section className={styles.invite} data-linked-invitation>
      {item ? <InviteRow item={item} inside={false} busy={busy}
        answer={(id, action) => answer(id, action, true)} /> : absent()}
      {feedback(id)}
    </section>;
  }

  const dashboard = sidebar && /^\/g\/[^/]+\/?$/.test(pathname);
  const card = <>
    {!open && (error === "inactive" || (missing && !showing)) && <section className={styles.card} data-sidebar={sidebar}>{feedback()}</section>}
    {showing && error !== "inactive" && <section className={styles.card} data-sidebar={sidebar} aria-live="polite">
      {missing && feedback()}
      {invitations.length === 1 ? <InviteRow item={invitations[0]} inside={false} busy={busy} answer={answer} /> :
        <button data-press="" type="button" className={styles.line} onClick={show}>
          <Avatar person={{ name: invitations[0].by, photo: null }} size={40} />
          <span>{t.groups.invites(invitations.length)}</span>{arrow}
        </button>}
      {invitations.length === 1 && feedback(invitations[0].id)}
    </section>}
  </>;
  return <Controls value={{ button, show, open, arrival, unread, dot, shortcut, linked, invitations, busy, error, answer, feedback, dashboardNotice: dashboard && card }}>
    {children}
    {!dashboard && card}
    <div ref={drawer} className={styles.anchor} data-sidebar={sidebar}>
    <Sheet anchor={button} title={copy.bell} kind={wide ? "panel" : "full"} open={open}
      onClose={close}>
      <h2 className={styles.heading}>
        {detail ? <>
          <IconButton key="detail" autoFocus icon={ArrowLeft} label={t.back} onClick={() => select(undefined)} />
          <span>{source.name}</span>
        </> : <>
          {!wide && <IconButton icon={ArrowLeft} label={t.back} onClick={close} />}
          <span>{copy.bell}</span>
        </>}
      </h2>
      <div className={styles.list} inert={detail}>
        {failed && <Retry quiet={invitations.length > 0} retry={() => load(true)} />}
        {loading && !list && <Loading />}
        {feedback()}
        {invitations.map(item => <div key={item.id} className={styles.invite}>
          <InviteRow item={item} inside busy={busy || loading} answer={answer} />
          {feedback(item.id)}
        </div>)}
        {list?.entries.map(entry => {
          const origin = list.groups.find(g => g.id === entry.group);
          if (!origin || !entry.who) return null;
          return <button data-press="" key={entry.id} type="button" className={styles.notice} data-new={entry.unread}
            onClick={() => navigate(peopleHref(entry.group))}>
            <Avatar person={{ name: entry.who, photo: null }} size={32} />
            <span><b>{entry.who}</b> {t.groups.firstEntry(origin.name)}
              <small><time dateTime={entry.at}>{when(entry.at, locale)}</time></small>
            </span>{arrow}
          </button>;
        })}
        {list?.corrections.map(c => <div className={styles.correction} key={c.id}>
          <span>
            {c.email ? t.person.changedMine(c.by, c.email) : t.person.changed(c.by, c.who)}
            {c.undo && <small>{t.person.undoWindow}</small>}
          </span>
          {c.undo && <EmailUndo id={c.id} mine={c.mine} done={() => load(true)} />}
        </div>)}
        {list && !error && !invitations.length && !list.entries.length && !list.corrections.length && !list.rows.length && <Empty>{t.groups.noNotices}</Empty>}
        {list?.rows.map(row => {
          const { post, by, kind, more, note, at } = row;
          const origin = list.groups.find(g => g.id === row.group);
          const author = origin?.members.find(m => m.id === by);
          if (!origin || !author) return null;
          const type = typeName(post.type, origin.types, t.types);
          const photo = post.photos.find(p => !p.once);
          const description = note ? copy.said(kind === "reply", note.text)
            : kind === "tag" ? copy.tag(type) : copy.reacted(type, more ? number.format(more) : undefined);
          return <button data-press="" type="button" className={styles.notice} key={JSON.stringify([origin.id, post.id, kind, note?.id])}
            data-new={row.unread} onClick={event => {
              notice.current = event.currentTarget;
              select(row);
            }}>
            <Avatar person={author} size={32} />
            <span><span className={note ? styles.comment : undefined}><b>{author.name}</b> {description}</span>
              <small>{list.groups.length > 1 && origin.name + " · "}<time dateTime={at}>{when(at, locale)}</time></small>
            </span>
            {!photo && post.photos.length > 0
              ? <span className={styles.mini}><Eye aria-label={copy.once} size={22} strokeWidth={1.75} /></span>
              : <WorkoutImage width={48} height={60} photo={photo?.id}
                fallback={typePicture(post.type, origin.types, origin.id)} />}
          </button>;
        })}
      </div>
      {source && selected && me && <GroupProvider group={{ ...source, me, today, timeZone }}>
        <PhotoViewer inline={detail} onNavigate={close} posts={[selected.post]} start={{ post: selected.post.id, comment: selected.note?.id }}
          onClose={() => select(undefined)} />
      </GroupProvider>}
    </Sheet>
    </div>
  </Controls>;
}
