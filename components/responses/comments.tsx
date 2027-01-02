import { ArrowUp, Reply, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { isDesktop } from "@/components/group/phone-only";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Confirmation } from "@/components/ui/confirmation";
import { submitOnce } from "@/components/ui/disclosure";
import { IconButton } from "@/components/ui/icon-button";
import { motion, reducedMotion } from "@/components/ui/motion";
import { useGone } from "@/components/ui/undo";
import type { Note } from "@/lib/domain/responses";
import type { useThread } from "./use-thread";
import styles from "./responses.module.css";

type Draft = { id?: string; text: string; replyTo?: string; replyNote?: string; prefix?: string };
const drafts = new Map<string, Draft>();

export function Denied({ text, gone }: { text: string; gone: boolean }) {
  return <p role="alert" data-draft={gone || undefined}>{text}</p>;
}

export function keepField(event: Pick<React.MouseEvent, "target" | "preventDefault">) {
  if ((event.target as Element).closest("button")) event.preventDefault();
}

export function revealDeleteError(card: HTMLElement) {
  if (card.querySelector('[role="alert"]')) {
    card.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "instant" : "smooth" });
  }
}

export function scrollToComment(list: Pick<HTMLElement, "children" | "lastElementChild">, target?: string) {
  if (!target) return;
  const item = target === "last" ? list.lastElementChild : Array.from(list.children).find(el => el.id === target);
  if (!item) return target;
  item.scrollIntoView({ block: "nearest" });
}

type Row = Pick<DOMRect, "top" | "bottom">;

export function commentOffset(view: Row, first: Row, second?: Row) {
  const end = second && second.bottom - first.top <= view.bottom - view.top ? second : first;
  return Math.min(first.top - view.top, end.bottom - view.bottom);
}

export function glide(column: HTMLElement, to: number, done?: () => void) {
  const from = column.scrollTop;
  const timing = motion("surface");
  function finish() {
    column.scrollTo(0, to);
    done?.();
  }
  if (!timing.duration || !column.animate || from === to) return finish();
  const clock = column.animate([{}, {}], timing);
  let frame = requestAnimationFrame(step);
  function step() {
    const progress = clock.effect?.getComputedTiming().progress;
    if (progress != null) column.scrollTo(0, from + (to - from) * progress);
    frame = requestAnimationFrame(step);
  }
  clock.onfinish = () => {
    cancelAnimationFrame(frame);
    finish();
  };
  return () => {
    clock.onfinish = null;
    clock.cancel();
    cancelAnimationFrame(frame);
  };
}

export function Comments({ column, thread, notes, open, full, target, children, show, question, ask }: {
  thread: Pick<ReturnType<typeof useThread>, "key" | "write" | "pending" | "data" | "denied">;
  notes: Note[];
  column?: HTMLDivElement | null;
  open: boolean | "closing";
  full?: boolean;
  target?: string;
  children: React.ReactNode;
  show: (open: boolean) => void;
  question?: string;
  ask: (id?: string) => void;
}) {
  const { me, members } = useGroup();
  const { t } = useText();
  const copy = t.responses;
  const shown = useGone(notes, note => note.id);
  const { key, write, pending } = thread;
  const [draft, setDraft] = useState<Draft>(() => drafts.get(key) ?? { text: "" });
  const [focus, setFocus] = useState(target);
  const [sending, setSending] = useState(false);
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const height = useRef<number>(undefined);
  const jump = useRef(target);
  const origin = useRef(0);
  const ready = !!thread.data;
  useLayoutEffect(() => {
    if (!column || !open) {
      origin.current = column?.scrollTop ?? 0;
      return;
    }
    if (open === "closing") return glide(column, origin.current, () => show(false));
    const rows = list.current?.children;
    if (!ready || !rows?.length || jump.current) return;
    const offset = commentOffset(column.getBoundingClientRect(), rows[0].getBoundingClientRect(), rows[1]?.getBoundingClientRect());
    return glide(column, column.scrollTop + offset);
  }, [column, open, ready, show]);
  useLayoutEffect(() => {
    const node = list.current;
    if (!node || full) return;
    const item = Array.from(node.children).find(el => el.id === focus);
    (item ?? input.current)?.scrollIntoView({ block: "nearest" });
  }, [focus, full, open, notes.length, sending]);

  useEffect(() => {
    if (column && open === true && list.current && jump.current) {
      jump.current = scrollToComment(list.current, jump.current);
    }
  });

  useLayoutEffect(() => {
    if (!column || !draft.replyNote || !open) return;
    const observer = new ResizeObserver(() => {
      if (document.activeElement === input.current && list.current) scrollToComment(list.current, draft.replyNote);
    });
    observer.observe(column);
    return () => observer.disconnect();
  }, [column, draft.replyNote, open]);

  useLayoutEffect(() => {
    if (!question || !open) return;
    const card = list.current?.querySelector<HTMLElement>('[role="group"]');
    if (!card) return;
    const observer = new ResizeObserver(() => revealDeleteError(card));
    observer.observe(card);
    return () => observer.disconnect();
  }, [question, open]);

  function change(next: Draft) {
    if (next.text) {
      next = { ...next, id: crypto.randomUUID() };
      drafts.set(key, next);
    } else drafts.delete(key);
    setDraft(next);
  }

  function finish(destination: HTMLElement | null) {
    ask();
    destination?.focus({ preventScroll: true });
  }

  async function remove(note: Note) {
    const { id, text } = note;
    const removed = await write("DELETE", { id });
    if (!removed) throw new Error();
    finish(list.current);
    if (removed === "absent") return;
    shown.remove(note, { text: copy.removed, height: height.current, undo: async () => {
      if (!await write("PATCH", { id, text })) throw new Error();
      jump.current = id;
      setFocus(id);
    } });
  }

  async function send() {
    setSending(true);
    try {
      if (await write("POST", { id: draft.id, text: draft.text, replyTo: draft.replyTo })) {
        if (drafts.get(key)?.id === draft.id) change({ text: "" });
        setFocus(undefined);
        if (full) {
          if (isDesktop()) input.current?.focus();
          else input.current?.blur();
          jump.current = "last";
          if (open !== true) show(true);
        }
      }
    } finally {
      setSending(false);
    }
  }

  const rows = open && <div ref={list} data-thread={full ? "" : undefined} tabIndex={-1} className={styles.thread}
    aria-label={copy.comments} data-no-swipe="" aria-live="polite" onMouseDown={keepField}>
    {thread.data?.count === 0 && !sending && <p>{copy.empty}</p>}
    {shown.render(note => {
      const author = members.find(m => m.id === note.by);
      return author && <div id={note.id} className={styles.note} data-target={focus === note.id}>
        <Avatar person={author} size={32} />
        <p><b>{author.name}</b> {note.text}</p>
        {author.id === me.id
          ? <IconButton label={copy.remove} icon={Trash2} disabled={pending} onClick={event => {
            trigger.current = event.currentTarget;
            height.current = event.currentTarget.parentElement?.offsetHeight;
            ask(note.id);
          }} />
          : <IconButton label={copy.reply(author.name)} icon={Reply} disabled={pending} onClick={() => {
            const prefix = copy.prefix(author.name);
            change({ text: prefix, prefix, replyTo: author.id, replyNote: note.id });
            input.current?.focus();
          }} />}
        {question === note.id && <Confirmation title={copy.remove} cancelLabel={t.post.cancel}
          confirmLabel={t.delete} failure={t.camera.eraseFailed} busyLabel={pending ? t.camera.saving : undefined} returnFocus={trigger}
          onCancel={() => finish(trigger.current)} onConfirm={() => remove(note)} />}
      </div>;
    })}
    {sending && !notes.some(note => note.id === draft.id) && <div className={styles.note} aria-busy="true">
      <Avatar person={me} size={32} /><p><b>{me.name}</b> {draft.text}</p>
    </div>}
  </div>;
  return <>
    {column ? createPortal(rows, column) : rows}
    {children}
    {thread.denied?.comment && <Denied {...thread.denied} />}
    <form data-draft={draft.text ? me.id : undefined} className={styles.compose} data-no-swipe="" onSubmit={e => {
      e.preventDefault();
      if (thread.data && !pending && draft.text.trim()) void submitOnce(lock, send);
    }}>
      <input ref={input} maxLength={280} autoComplete="off" disabled={!thread.data && !draft.text} readOnly={pending || !thread.data}
        aria-label={copy.comment} placeholder={copy.compose} value={draft.text}
        onChange={e => {
          const text = e.target.value;
          change(draft.prefix && text.startsWith(draft.prefix) ? { ...draft, text } : { text });
        }} />
      <IconButton type="submit" label={copy.send} icon={ArrowUp} disabled={!thread.data || pending || !draft.text.trim()}
        busyLabel={sending ? t.camera.saving : undefined} />
    </form>
  </>;
}
