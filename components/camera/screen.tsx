"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useText } from "@/components/language";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { IconButton } from "@/components/ui/icon-button";
import { Editor } from "@/components/log/editor";
import { Done } from "@/components/log/done";
import { Photo, prepare, useFailure } from "@/components/log/photo";
import type { Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { Lens } from "./lens";
import { Navigation } from "./navigation";
import { Stack } from "./stack";
import s from "./screen.module.css";

export function Camera(props: { posts: Post[] }) {
  const { id, me } = useGroup();
  return <Screen key={JSON.stringify([id, me.id])} {...props}/>;
}

function Screen({ posts }: { posts: Post[] }) {
  const { options } = useTypes();
  const router = useRouter();
  const { me } = useGroup();
  const { t: { camera: c } } = useText();
  const failure = useFailure();
  const [draft, setDraft] = useState<Draft>();
  const editId = useSearchParams().get("edit");
  const [selected, setEditing] = useState<Post>();
  const editing = selected ?? posts.find(item => item.mine && item.id === editId);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<{ post: Post; file: Blob | null }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function capture(file: Blob | null) {
    setError("");
    setBusy(true);
    try {
      setDraft({
        id: crypto.randomUUID(), photo: file ? await prepare(file) : null,
        people: [me.id], once: false, type: options[0]?.id ?? "otro",
      });
      setOpen(true);
    } catch (err) {
      setError(failure(err, true));
    } finally {
      setBusy(false);
    }
  }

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
    router.refresh();
  }

  if (editing || open) return <main className={s.form}>
    <Editor posts={posts} post={editing} initial={editing ? undefined : draft}
      onBack={next => {
        if (!editing) setDraft(next);
        finishEditing();
        setOpen(false);
      }}
      onDeleted={close}
      onSaved={(post, file) => {
        if (!editing) setDraft(undefined);
        setOpen(false);
        finishEditing();
        setDone({ post, file });
        router.refresh();
      }}/>
  </main>;

  if (done) return <Done {...done} posts={posts} onEdit={() => setEditing(done.post)} onClose={close}/>;

  return <main className={s.screen}>
    <Navigation posts={posts}/>
    {draft && <div className={s.resume}>
      <button onClick={() => setOpen(true)}>
        {draft.photo && <span><Photo file={draft.photo}/></span>}
        {c.resume}
      </button>
      <IconButton icon={X} label={c.discard} onClick={() => setDraft(undefined)}/>
    </div>}
    {error && <p role="alert">{error}</p>}
    <Lens onPhoto={capture} busy={busy}>
      <Stack posts={posts} onEdit={setEditing}/>
    </Lens>
  </main>;
}
