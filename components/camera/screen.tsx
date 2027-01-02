"use client";

import { Feedback } from "@/components/ui/feedback";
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
import { LeavePage } from "@/components/ui/leave";
import { reducedMotion } from "@/components/ui/motion";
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
  const [leaving, setLeaving] = useState(false);
  const { capture: prepare, busy, error } = useCapture(next => {
    setDraft(next);
    setOpen(true);
  });
  const form = useRef<HTMLElement>(null);
  useKeyboard(form, !!editing || open);
  const lock = useRef(false);
  const [origin, setOrigin] = useState<DOMRect>();
  const capture = (getFile: () => Promise<Blob | null>, box?: DOMRect) =>
    captureOnce(lock, !!draft, () => {
      setOrigin(box);
      return prepare(getFile);
    });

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
    setLeaving(false);
    finishEditing();
    refresh();
  }

  function discard() {
    if (!editing) setDraft(undefined);
    setOpen(false);
    close();
  }

  if (editing || open) {
    const editor = <Editor origin={editing ? undefined : origin} page={!editId} posts={posts} post={editing} initial={editing ? undefined : draft}
      onDraft={setDraft} onBack={() => {
        setOrigin(undefined);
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
      }}/>;
    return <main ref={form} className={s.form}>{editing ? <LeavePage>{editor}</LeavePage> : editor}</main>;
  }

  const dismiss = () => reducedMotion() ? close() : setLeaving(true);
  const receipt = done && <div key="done" className={s.receipt} data-leaving={leaving || undefined} inert={leaving}
    onAnimationEnd={event => { if (event.target === event.currentTarget) close(); }}>
    <LeavePage onClose={dismiss}><Done {...done} posts={posts} onEdit={() => setEditing(done.post)}
      onClose={dismiss}/></LeavePage>
  </div>;

  const empty = !posts.length && !started;
  const shown = !done || leaving;
  return <>{receipt}{shown && <main key="camera" className={s.screen} data-empty={empty || undefined}>
    <Navigation posts={posts}/>
    {welcome}
    {draft && <Resume className={s.resume} draft={draft} resume={() => setOpen(true)} discard={discard}/>}
    {error && <Feedback>{error}</Feedback>}
    {empty ? <EmptyGroup add={() => start(true)} /> : <Lens side={side} onPhoto={capture} busy={busy || !!draft}>
      <NewsStack posts={posts} onEdit={setEditing}/>
    </Lens>}
    {empty && people}
  </main>}{shown && !empty && people}</>;
}
