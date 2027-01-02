import { ArrowUp, Reply, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { useGone } from "@/components/ui/undo";
import type { Note } from "@/lib/domain/responses";
import type { useThread } from "./use-thread";
import styles from "./responses.module.css";

type Draft = { id?: string; text: string; replyTo?: string; prefix?: string };
const drafts = new Map<string, Draft>();

export function Denied({ text, gone }: { text: string; gone: boolean }) {
  return <p role="alert" data-draft={gone || undefined}>{text}</p>;
}

export function Comments({ thread, notes, open, target, children, show }: {
  thread: Pick<ReturnType<typeof useThread>, "key" | "write" | "pending" | "data" | "denied">;
  notes: Note[];
  open: boolean;
  target?: string;
  children: React.ReactNode;
  show: () => void;
}) {
  const { me, members } = useGroup();
  const { t: { responses: t } } = useText();
  const shown = useGone(notes, note => note.id);
  const { key, write, pending } = thread;
  const [draft, setDraft] = useState<Draft>(() => drafts.get(key) ?? { text: "" });
  const [focus, setFocus] = useState(target);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const item = Array.from(node.children).find(el => el.id === focus);
    node.scrollTop = item instanceof HTMLElement ? item.offsetTop : node.scrollHeight;
  }, [focus, open, notes.length]);

  function change(next: Draft) {
    if (next.text) {
      next = { ...next, id: crypto.randomUUID() };
      drafts.set(key, next);
    } else drafts.delete(key);
    setDraft(next);
  }
  async function remove(note: Note) {
    const { id, text } = note;
    const height = document.getElementById(id)?.offsetHeight;
    if (await write("DELETE", { id })) shown.remove(note, { text: t.removed, height, undo: async () => {
      if (!await write("PATCH", { id, text })) throw new Error();
    } });
  }
  return <>
    {open && <div ref={list} className={styles.thread} aria-label={t.comments}>
      {thread.data && !notes.length && <p>{t.empty}</p>}
      {shown.render(note => {
        const author = members.find(m => m.id === note.by);
        return author && <div id={note.id} className={styles.note} data-target={focus === note.id}>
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
    </div>}
    {children}
    {thread.denied?.comment && <Denied {...thread.denied} />}
    <form data-draft={draft.text ? me.id : undefined} className={styles.compose} onSubmit={async e => {
      e.preventDefault();
      if (thread.data && !pending && draft.text.trim() && await write("POST", { id: draft.id, text: draft.text, replyTo: draft.replyTo })) {
        input.current?.blur();
        change({ text: "" });
        setFocus(undefined);
        show();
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
