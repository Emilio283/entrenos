import { Empty, Feedback } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { ArrowUp, Reply, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { isDesktop } from "@/components/group/phone-only";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Confirmation } from "@/components/ui/confirmation";
import { submitOnce } from "@/components/ui/disclosure";
import { IconButton } from "@/components/ui/icon-button";
import { reducedMotion } from "@/components/ui/motion";
import { useGone } from "@/components/ui/undo";
import type { Note } from "@/lib/domain/responses";
import type { useThread } from "./use-thread";
import styles from "./responses.module.css";

type Draft = { id?: string; text: string; replyTo?: string; prefix?: string };
const drafts = new Map<string, Draft>();

export function Denied({ text, gone }: { text: string; gone: boolean }) {
  return <p role="alert" data-draft={gone || undefined}>{text}</p>;
}

// Losing focus gives the photo its height back, which moves a button before its click lands.
export function keepField(event: Pick<React.MouseEvent, "target" | "preventDefault">) {
  if ((event.target as Element).closest("button")) event.preventDefault();
}

export function revealDeleteError(card: HTMLElement) {
  if (card.querySelector('[role="alert"]:not(:empty)')) {
    card.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "instant" : "smooth" });
  }
}

export function Comments({ thread, notes, open, full, sendFailed, target, children, show, question, ask }: {
  thread: Pick<ReturnType<typeof useThread>, "key" | "write" | "pending" | "data" | "denied"> & { forget?: () => void };
  notes: Note[];
  open: boolean;
  full?: boolean;
  sendFailed?: boolean;
  target?: string;
  children: React.ReactNode;
  show: () => void;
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

  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    const item = Array.from(node.children).find(el => el.id === focus);
    if (full) node.scrollTop = item instanceof HTMLElement ? item.offsetTop : node.scrollHeight;
    else (item ?? input.current)?.scrollIntoView({ block: "nearest" });
  }, [focus, full, open, notes.length, sending]);

  useLayoutEffect(() => {
    if (!question || !open) return;
    const card = list.current?.querySelector<HTMLElement>('[role="group"]');
    if (!card) return;
    const observer = new MutationObserver(() => revealDeleteError(card));
    observer.observe(card, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [question, open]);

  function clearError() {
    if (sendFailed || (thread.denied?.comment && !thread.denied.gone)) thread.forget?.();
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
      setFocus(id);
    } });
  }

  async function send() {
    clearError();
    if (!full && !sendFailed && !thread.denied?.comment) setListHeight(list.current?.offsetHeight);
    setSending(true);
    try {
      if (await write("POST", { id: draft.id, text: draft.text, replyTo: draft.replyTo })) {
        if (full) {
          if (isDesktop()) input.current?.focus();
          else input.current?.blur();
        }
        if (drafts.get(key)?.id === draft.id) change({ text: "" });
        setFocus(undefined);
        if (full && !open) show();
      }
    } finally {
      setSending(false);
    }
  }

  const rows = open && <div ref={list} tabIndex={-1} className={styles.thread} aria-label={copy.comments} data-no-swipe="" aria-live="polite" onMouseDown={keepField}>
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
              change({ text: prefix, prefix, replyTo: author.id });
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
  const error = (sendFailed || thread.denied?.comment) && <Feedback className={styles.sendError}>
    {thread.denied?.comment ? <span data-draft={thread.denied.gone || undefined}>{thread.denied.text}</span> : t.saveFailed}
  </Feedback>;
  return <>
    {full ? <>{rows}{children}{error}</> : <div className={styles.inlineList}
      style={{ height: sending || error ? listHeight : undefined }}>{rows}{children}{error}</div>}
    <form onMouseDown={keepField} data-draft={draft.text ? me.id : undefined} className={styles.compose + " " + field.row} data-no-swipe="" onSubmit={e => {
      e.preventDefault();
      if (thread.data && !pending && draft.text.trim()) void submitOnce(lock, send);
    }}>
      <input className={field.field} ref={input} maxLength={280} autoComplete="off" disabled={!thread.data && !draft.text} readOnly={pending || !thread.data}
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
