"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useText } from "@/components/language";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { IconButton } from "@/components/ui/icon-button";
import { Editor } from "@/components/log/editor";
import { Done, type Sharing } from "@/components/log/done";
import { Photo, prepare, useFailure } from "@/components/log/photo";
import type { Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { captureOnce } from "./capture";
import { Lens } from "./lens";
import { Navigation } from "./navigation";
import { NewsStack } from "@/components/news/stack";
import s from "./screen.module.css";

export function Camera(props: { posts: Post[] } & Sharing) {
  const { id, me } = useGroup();
  return <Screen key={JSON.stringify([id, me.id])} {...props}/>;
}

function Screen({ posts, ...sharing }: { posts: Post[] } & Sharing) {
  const { options } = useTypes();
  const router = useRouter();
  const { me } = useGroup();
  const { t: { camera: c } } = useText();
  const failure = useFailure();
  const [draft, setDraft] = useState<Draft>();
  const [editing, setEditing] = useState<Post>();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<{ post: Post; file: Blob | null }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lock = useRef(false);
  function capture(getFile: () => Promise<Blob | null>) {
    return captureOnce(lock, !!draft, async () => {
      setError("");
      setBusy(true);
      try {
        const file = await getFile();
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
    });
  }

  function close() {
    setDone(undefined);
    setEditing(undefined);
    router.refresh();
  }

  if (editing || open) return <main className={s.form}>
    <Editor posts={posts} post={editing} initial={editing ? undefined : draft}
      onBack={next => {
        if (!editing) setDraft(next);
        setEditing(undefined);
        setOpen(false);
      }}
      onDeleted={() => {
        if (!editing) setDraft(undefined);
        setOpen(false);
        close();
      }}
      onSaved={(post, file) => {
        if (!editing) setDraft(undefined);
        setOpen(false);
        setEditing(undefined);
        setDone({ post, file });
        router.refresh();
      }}/>
  </main>;

  if (done) return <Done {...done} {...sharing} posts={posts} onEdit={() => setEditing(done.post)} onClose={close}/>;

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
    <Lens onPhoto={capture} busy={busy || !!draft}>
      <NewsStack posts={posts} onEdit={setEditing}/>
    </Lens>
  </main>;
}
