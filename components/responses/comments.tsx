import { Empty, Feedback } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { ArrowUp, Reply, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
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
  if (card.querySelector('[role="alert"]:not(:empty)')) {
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

export function keyboardTarget(view: Row, rows: Element[], reply?: string) {
  return (reply && rows.find(row => row.id === reply)) || rows.findLast(row => {
    const { top, bottom } = row.getBoundingClientRect();
    return top >= view.top - 1 && bottom <= view.bottom + 1;
  }) || rows.at(-1);
}

export function commentFocus(view: Row, rows: Element[], reply?: string) {
  const reading = keyboardTarget(view, rows, reply);
  return (sideways: boolean) => sideways && !reply ? rows.at(-1) : reading;
}

export function glide(column: HTMLElement, to: number, done?: () => void, speed: "surface" | "adjust" = "surface") {
  const from = column.scrollTop;
  const timing = motion(speed);
  function finish() {
    column.scrollTo(0, to);
    done?.();
  }
  if (!timing.duration || !column.animate || from === to) {
    finish();
    return;
  }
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

export function measureSendError(viewer: HTMLElement, error: HTMLElement) {
  const measure = () => viewer.style.setProperty("--send-error", error.offsetHeight + "px");
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(error);
  return () => {
    observer.disconnect();
    viewer.style.removeProperty("--send-error");
  };
}

export function Comments({ column, thread, notes, open, full, sendError, target, children, show, onSent, question, ask }: {
  thread: Pick<ReturnType<typeof useThread>, "key" | "write" | "pending" | "data" | "denied"> & { forget?: () => void };
  notes: Note[];
  column?: HTMLDivElement | null;
  open: boolean | "closing";
  full?: boolean;
  sendError?: string;
  target?: string;
  children: React.ReactNode;
  show: (open: boolean) => void;
  onSent?: () => void;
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
  const [listHeight, setListHeight] = useState<number>();
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const height = useRef<number>(undefined);
  const jump = useRef(target);
  const origin = useRef(0);
  const stopOpening = useRef<(() => void) | undefined>(undefined);
  const ready = !!thread.data;
  const failed = sendError || thread.denied?.comment;

  useLayoutEffect(() => {
    const viewer = column?.parentElement;
    const error = input.current?.form?.previousElementSibling;
    if (!viewer || !failed || !(error instanceof HTMLElement)) return;
    return measureSendError(viewer, error);
  }, [column, failed]);
  useLayoutEffect(() => {
    if (!column || !open) {
      origin.current = column?.scrollTop ?? 0;
      return;
    }
    if (open === "closing") return glide(column, origin.current, () => show(false));
    const rows = list.current?.children;
    if (!ready || !rows?.length || jump.current) return;
    const offset = commentOffset(column.getBoundingClientRect(), rows[0].getBoundingClientRect(), rows[1]?.getBoundingClientRect());
    stopOpening.current = glide(column, column.scrollTop + offset);
    return stopOpening.current;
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

  function capture(reply = draft.replyNote) {
    if (!column || open !== true || !list.current) return;
    stopOpening.current?.();
    const detail = commentFocus(column.getBoundingClientRect(), Array.from(list.current.children), reply);
    column.dispatchEvent(new CustomEvent("commentfocus", { detail }));
  }

  const keyboardOpen = useEffectEvent(() => capture());
  useLayoutEffect(() => {
    const field = input.current;
    if (!column || !field) return;
    field.addEventListener("keyboardopen", keyboardOpen);
    return () => field.removeEventListener("keyboardopen", keyboardOpen);
  }, [column]);

  useLayoutEffect(() => {
    if (!question || !open) return;
    const card = list.current?.querySelector<HTMLElement>('[role="group"]');
    if (!card) return;
    const observer = new MutationObserver(() => revealDeleteError(card));
    observer.observe(card, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [question, open]);

  function clearError() {
    if (sendError || (thread.denied?.comment && !thread.denied.gone)) thread.forget?.();
  }

  function change(next: Draft) {
    clearError();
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
    clearError();
    if (!full && !sendError && !thread.denied?.comment) setListHeight(list.current?.offsetHeight);
    setSending(true);
    try {
      if (await write("POST", { id: draft.id, text: draft.text, replyTo: draft.replyTo })) {
        if (drafts.get(key)?.id === draft.id) change({ text: "" });
        setFocus(undefined);
        if (full) {
          if (isDesktop()) input.current?.focus();
          else {
            column?.dispatchEvent(new CustomEvent("commentfocus"));
            input.current?.blur();
          }
          jump.current = "last";
          if (open !== true) show(true);
          onSent?.();
        }
      }
    } finally {
      setSending(false);
    }
  }

  const rows = open && <div ref={list} data-thread={full ? "" : undefined} tabIndex={-1} className={styles.thread}
    aria-label={copy.comments} data-no-swipe="" aria-live="polite" onMouseDown={keepField}>
    {thread.data?.count === 0 && !sending && <Empty>{copy.empty}</Empty>}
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
            input.current?.focus({ preventScroll: !!column });
            capture(note.id);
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
  const error = failed && <Feedback className={styles.sendError}>
    {thread.denied?.comment ? <span data-draft={thread.denied.gone || undefined}>{thread.denied.text}</span> : sendError}
  </Feedback>;
  return <>
    {full ? <>{column ? createPortal(rows, column) : rows}{children}{error}</> : <div className={styles.inlineList}
      style={{ height: sending || error ? listHeight : undefined }}>{rows}{children}{error}</div>}
    <form onMouseDown={keepField} data-draft={draft.text ? me.id : undefined} className={styles.compose + " " + field.row} data-no-swipe="" onSubmit={e => {
      e.preventDefault();
      if (thread.data && !pending && draft.text.trim()) void submitOnce(lock, send);
    }}>
      <input className={field.field} ref={input} maxLength={280} autoComplete="off" disabled={!thread.data && !draft.text} readOnly={pending || !thread.data}
        data-fixed-field={column ? "" : undefined} onFocus={() => capture()}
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
