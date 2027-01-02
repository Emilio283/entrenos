"use client";

import { useRef, useState } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { useSearchParams } from "next/navigation";
import { EmptyGroup } from "@/components/empty-group";
import { useGroup } from "@/components/group/context";
import { editable } from "@/components/news/rules";
import { Editor } from "@/components/log/editor";
import { Done } from "@/components/log/done";
import { Resume, useWorkoutDraft } from "@/components/log/draft";
import { useCapture } from "@/components/log/photo";
import type { Post } from "@/lib/domain/posts";
import { captureOnce } from "./capture";
import type { Facing } from "./session";
import { Lens } from "./lens";
import { Navigation } from "./navigation";
import { NewsStack } from "@/components/news/stack";
import { useKeyboard } from "@/components/ui/use-keyboard";
import s from "./screen.module.css";

type Props = { posts: Post[]; welcome?: React.ReactNode; people?: React.ReactNode };

export function Camera(props: Props) {
  const { id, me } = useGroup();
  return <Screen key={JSON.stringify([id, me.id])} {...props}/>;
}

function Screen({ posts, welcome, people }: Props) {
  const refresh = useRefresh();
  const { me } = useGroup();
  const side = useRef<Facing>("environment");
  const [started, start] = useState(false);
  const editId = useSearchParams().get("edit");
  const [selected, setEditing] = useState<Post>();
  const editing = selected ?? editable(posts, me.id, editId);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useWorkoutDraft(posts, open);
  const [done, setDone] = useState<{ post: Post; file: Blob | null }>();
  const { capture: prepare, busy, error } = useCapture(next => {
    setDraft(next);
    setOpen(true);
  });
  const form = useRef<HTMLElement>(null);
  useKeyboard(form, !!editing || open);
  const lock = useRef(false);
  const capture = (getFile: () => Promise<Blob | null>) =>
    captureOnce(lock, !!draft, () => prepare(getFile));

  function finishEditing() {
    setEditing(undefined);
    if (editId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("edit");
      window.history.replaceState(null, "", url);
    }
  }

  function close() {
    setDone(undefined);
    finishEditing();
    refresh();
  }

  function discard() {
    if (!editing) setDraft(undefined);
    setOpen(false);
    close();
  }

  if (editing || open) return <main ref={form} className={s.form}>
    <Editor page={!editId} posts={posts} post={editing} initial={editing ? undefined : draft}
      onDraft={setDraft} onBack={() => {
        finishEditing();
        setOpen(false);
      }}
      onDeleted={discard}
      onSaved={(post, file) => {
        side.current = "environment";
        if (!editing) setDraft(undefined);
        setOpen(false);
        finishEditing();
        setDone({ post, file });
        refresh();
      }}/>
  </main>;

  if (done) return <Done {...done} posts={posts} onEdit={() => setEditing(done.post)} onClose={close}/>;

  const screen = <main className={s.screen} data-empty={(!posts.length && !started) || undefined}>
    <Navigation posts={posts}/>
    {welcome}
    {draft && <Resume className={s.resume} draft={draft} resume={() => setOpen(true)} discard={discard}/>}
    {error && <p role="alert">{error}</p>}
    {!posts.length && !started ? <EmptyGroup add={() => start(true)} /> : <Lens side={side} onPhoto={capture} busy={busy || !!draft}>
      <NewsStack posts={posts} onEdit={setEditing}/>
    </Lens>}
    {!posts.length && !started && people}
  </main>;
  return posts.length && people ? <>{screen}{people}</> : screen;
}
