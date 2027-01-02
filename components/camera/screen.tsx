"use client";

import { useRef, useState } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { EmptyGroup } from "@/components/empty-group";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { IconButton } from "@/components/ui/icon-button";
import { editable } from "@/components/news/rules";
import { Editor } from "@/components/log/editor";
import { Done } from "@/components/log/done";
import { Photo, useCapture } from "@/components/log/photo";
import type { Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { captureOnce } from "./capture";
import type { Facing } from "./session";
import { Lens } from "./lens";
import { Navigation } from "./navigation";
import { NewsStack } from "@/components/news/stack";
import { reducedMotion } from "@/components/ui/motion";
import { useKeyboard } from "@/components/ui/use-keyboard";
import s from "./screen.module.css";

type Props = { posts: Post[]; welcome?: React.ReactNode };

export function Camera(props: Props) {
  const { id, me } = useGroup();
  return <Screen key={JSON.stringify([id, me.id])} {...props}/>;
}

function Screen({ posts, welcome }: Props) {
  const refresh = useRefresh();
  const { me } = useGroup();
  const { t: { camera: c } } = useText();
  const side = useRef<Facing>("environment");
  const [started, start] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const editId = useSearchParams().get("edit");
  const [selected, setEditing] = useState<Post>();
  const editing = selected ?? editable(posts, me.id, editId);
  const [open, setOpen] = useState(false);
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

  if (editing || open) return <main ref={form} className={s.form}>
    <Editor origin={editing ? undefined : origin} page={!editId} posts={posts} post={editing} initial={editing ? undefined : draft}
      onBack={next => {
        if (!editing) setDraft(next);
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
      }}/>
  </main>;

  const receipt = done && <div key="done" className={s.receipt} data-leaving={leaving || undefined} inert={leaving}
    onAnimationEnd={event => { if (event.target === event.currentTarget) close(); }}>
    <Done {...done} posts={posts} onEdit={() => setEditing(done.post)}
      onClose={() => reducedMotion() ? close() : setLeaving(true)}/>
  </div>;

  return <>{receipt}{(!done || leaving) && <main key="camera" className={s.screen}>
    <Navigation posts={posts}/>
    {welcome}
    {draft && <div data-draft={me.id} className={s.resume}>
      <button data-press="" onClick={() => setOpen(true)}>
        {draft.photo && <span><Photo file={draft.photo}/></span>}
        {c.resume}
      </button>
      <IconButton icon={X} label={c.discard} onClick={discard}/>
    </div>}
    {error && <p role="alert">{error}</p>}
    {!posts.length && !started ? <EmptyGroup add={() => start(true)} /> : <Lens side={side} onPhoto={capture} busy={busy || !!draft}>
      <NewsStack posts={posts} onEdit={setEditing}/>
    </Lens>}
  </main>}</>;
}
