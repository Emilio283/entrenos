"use client";

import { EmailUndo } from "@/components/people/email-undo";
import Image from "next/image";
import { ArrowLeft, Bell as BellIcon, Eye } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { GroupProvider, useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { PhotoViewer } from "@/components/viewer/photo-viewer";
import { photoUrl } from "@/lib/client/workouts";
import { typeName, typePicture } from "@/lib/domain/group-types";
import type { inbox, Notice } from "@/lib/domain/responses";
import styles from "./bell.module.css";

type Inbox = ReturnType<typeof inbox>;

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

export function Bell({ label, className = "", onOpenChange }: {
  label?: boolean; className?: string; onOpenChange?: (open: boolean) => void;
} = {}) {
  const group = useGroup();
  const { t, locale } = useText();
  const copy = t.responses;
  const [count, setCount] = useState(0);
  const [list, setList] = useState<Inbox>();
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [selected, select] = useState<Notice>();
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLButtonElement>(null);
  const version = useRef(0);
  const load = useCallback(async (mark: boolean) => {
    const current = ++version.current;
    try {
      const response = await fetch("/api/me/bell", { method: mark ? "POST" : "GET" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (current === version.current) {
        if (mark) setList(data);
        setCount(mark ? 0 : data.unread);
        setFailed(false);
      }
    } catch {
      if (current === version.current) {
        setList(undefined);
        setFailed(true);
      }
    }
  }, []);

  useEffect(() => {
    if (open) return;
    function refresh() { if (!document.hidden) load(false); }
    refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [open, load]);

  const unread = open ? 0 : count;
  const number = new Intl.NumberFormat(locale);
  const source = list?.groups.find(g => g.id === selected?.group);
  const me = source?.members.find(m => m.id === group.me.id);
  const detail = !!(label && source && selected && me);

  useLayoutEffect(() => {
    if (!open || detail || !notice.current) return;
    notice.current.focus({ preventScroll: true });
    notice.current = null;
  }, [open, detail]);

  function close() {
    notice.current = null;
    select(undefined);
    setOpen(false);
    onOpenChange?.(false);
    setList(undefined);
  }

  return <div className={styles.anchor} data-sidebar={label}>
    <button type="button" ref={button} className={styles.bell + " " + className} aria-haspopup="dialog" aria-expanded={open}
      aria-label={unread ? copy.unread(number.format(unread)) : copy.bell}
      onClick={event => {
        if (open) return close();
        event.currentTarget.focus({ preventScroll: true });
        setWide(window.matchMedia("(min-width: 900px)").matches);
        setOpen(true);
        onOpenChange?.(true);
        load(true);
      }}>
      <BellIcon aria-hidden size={22} strokeWidth={1.75} />
      {label && <span>{copy.bell}</span>}
      {!!unread && <sup>{number.format(unread)}</sup>}
    </button>
    <Sheet anchor={button} title={copy.bell} kind={wide ? "panel" : "full"} open={open}
      onClose={close}>
      <h2 className={styles.heading}>
        {detail ? <>
          <IconButton autoFocus icon={ArrowLeft} label={t.back} onClick={() => select(undefined)} />
          <span>{source.name}</span>
        </> : copy.bell}
      </h2>
      <div className={styles.list} inert={detail}>
        {failed && <Button kind="quiet" onClick={() => load(true)}>{t.retry}</Button>}
        {list?.corrections.map(c => <div key={c.id}>
          <span>{c.email ? t.person.changedMine(c.by, c.email) : t.person.changed(c.by, c.who)}</span>
          {c.undo && <EmailUndo id={c.id} mine={c.mine} done={() => load(true)} />}
        </div>)}
        {list && !list.corrections.length && !list.rows.length && <p>{copy.clear}</p>}
        {list?.rows.map(row => {
          const { post, by, kind, more, note, at } = row;
          const origin = list.groups.find(g => g.id === row.group);
          const author = origin?.members.find(m => m.id === by);
          if (!origin || !author) return null;
          const type = typeName(post.type, origin.types, t.types);
          const photo = post.photos.find(p => !p.once);
          const description = note ? copy.said(kind === "reply", note.text)
            : kind === "tag" ? copy.tag(type) : copy.reacted(type, more ? number.format(more) : undefined);
          return <button type="button" className={styles.notice} key={JSON.stringify([origin.id, post.id, kind, note?.id])}
            data-new={row.unread} onClick={event => {
              if (label) notice.current = event.currentTarget;
              select(row);
            }}>
            <Avatar person={author} size={32} />
            <span><b>{author.name}</b> {description}
              <small>{list.groups.length > 1 && origin.name + " · "}<time dateTime={at}>{when(at, locale)}</time></small>
            </span>
            {!photo && post.photos.length > 0
              ? <span className={styles.mini}><Eye aria-label={copy.once} size={22} strokeWidth={1.75} /></span>
              : <Image unoptimized width={48} height={60} alt=""
                src={photo ? photoUrl(photo.id) : typePicture(post.type, origin.types, origin.id)} />}
          </button>;
        })}
      </div>
      {source && selected && me && <GroupProvider group={{ ...source, me, today: group.today, timeZone: group.timeZone }}>
        <PhotoViewer inline={detail} onNavigate={close} posts={[selected.post]} start={{ post: selected.post.id, comment: selected.note?.id }}
          onClose={() => select(undefined)} />
      </GroupProvider>}
    </Sheet>
  </div>;
}
