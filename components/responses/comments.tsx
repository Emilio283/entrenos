import { ArrowUp, Reply, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { motion } from "@/components/ui/motion";
import { useUndo } from "@/components/ui/undo";
import type { Note } from "@/lib/domain/responses";
import type { useThread } from "./use-thread";
import styles from "./responses.module.css";

type Draft = { id?: string; text: string; replyTo?: string; prefix?: string };
const drafts = new Map<string, Draft>();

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

export function Comments({ thread, notes, open, target, children, show, column }: {
  column?: HTMLDivElement | null;
  thread: Pick<ReturnType<typeof useThread>, "key" | "write" | "pending" | "data">;
  notes: Note[];
  open: boolean | "closing";
  target?: string;
  children: React.ReactNode;
  show: (open: boolean) => void;
}) {
  const { me, members } = useGroup();
  const { t: { responses: t } } = useText();
  const undo = useUndo();
  const { key, write, pending } = thread;
  const [draft, setDraft] = useState<Draft>(() => drafts.get(key) ?? { text: "" });
  const [focus, setFocus] = useState(target);
  const jump = useRef(target);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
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
  useEffect(() => {
    if (open === true && column && list.current) jump.current = scrollToComment(list.current, jump.current);
  }, [column, open, notes, draft]);

  function change(next: Draft) {
    if (next.text) {
      next = { ...next, id: crypto.randomUUID() };
      drafts.set(key, next);
    } else drafts.delete(key);
    setDraft(next);
  }
  async function remove({ id, text }: Note) {
    if (await write("DELETE", { id })) undo(t.removed, async () => {
      if (!await write("PATCH", { id, text })) throw new Error();
    });
  }
  const rows = open && <div ref={list} data-thread="" className={styles.thread} aria-label={t.comments}>
    {thread.data && !notes.length && <p>{t.empty}</p>}
    {notes.map(note => {
      const author = members.find(m => m.id === note.by);
      return author && <div key={note.id} id={note.id} className={styles.note} data-target={focus === note.id}>
        <Avatar person={author} size={32} />
        <div><b>{author.name}</b><p>{note.text}</p></div>
        {author.id === me.id
          ? <IconButton label={t.remove} icon={Trash2} disabled={pending} onClick={() => remove(note)} />
          : <IconButton label={t.reply(author.name)} icon={Reply} disabled={pending} onClick={() => {
            const prefix = t.prefix(author.name);
            change({ text: prefix, prefix, replyTo: author.id });
            input.current?.focus();
          }} />}
      </div>;
    })}
  </div>;
  return <>
    {column ? createPortal(rows, column) : rows}
    {children}
    <form data-draft={draft.text ? me.id : undefined} className={styles.compose} onSubmit={async e => {
      e.preventDefault();
      if (thread.data && !pending && draft.text.trim() && await write("POST", { id: draft.id, text: draft.text, replyTo: draft.replyTo })) {
        input.current?.blur();
        jump.current = "last";
        change({ text: "" });
        setFocus(undefined);
        show(true);
      }
    }}>
      <input ref={input} maxLength={280} autoComplete="off" disabled={!thread.data && !draft.text} readOnly={pending || !thread.data}
        aria-label={t.comment} placeholder={t.compose} value={draft.text}
        onChange={e => {
          const text = e.target.value;
          change(draft.prefix && text.startsWith(draft.prefix) ? { ...draft, text } : { text });
        }} />
      <IconButton type="submit" label={t.send} icon={ArrowUp} disabled={!thread.data || pending || !draft.text.trim()} />
    </form>
  </>;
}
