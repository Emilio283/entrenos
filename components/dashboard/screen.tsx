"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useGroup } from "@/components/group/context";
import Link from "next/link";
import { Avatar } from "../avatar";
import { peopleHref } from "../groups/panel";
import { Sidebar } from "./sidebar";
import { EmptyGroup } from "@/components/empty-group";
import { useText } from "@/components/language";
import { Done } from "@/components/log/done";
import { editable } from "@/components/news/rules";
import { Editor } from "@/components/log/editor";
import { useCapture } from "@/components/log/photo";
import { useStories } from "@/components/news/viewer";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { Album } from "@/components/gallery/album";
import { Feed } from "./feed";
import { Year } from "@/components/year/year";
import s from "./dashboard.module.css";

type Props = { posts: Post[] };

export function useUpload(posts: Post[], move: (date: string) => void) {
  const router = useRouter();
  const [saved, setSaved] = useState<{ post: Post; file: Blob | null }>();
  const [editing, edit] = useState(false);

  function close() {
    edit(false);
    setSaved(undefined);
    router.refresh();
  }

  function onSaved(post: Post, file: Blob | null) {
    move(post.date);
    edit(false);
    setSaved({ post, file });
    router.refresh();
  }

  const done = saved && !editing ? <Done {...saved} posts={posts}
    onEdit={() => edit(true)} onClose={close} /> : undefined;
  return { done, onSaved, close, editing: editing ? saved?.post : undefined, back: () => edit(false) };
}

export function Dashboard({ posts }: Props) {
  const { today, me, id, name, members } = useGroup();
  const { t } = useText();
  const [selected, move] = useState<string>();
  const upload = useUpload(posts, move);
  const [initial, draft] = useState<Draft>();
  const { capture, busy, error } = useCapture(draft, posts.find(item => item.mine)?.type);
  const input = useRef<HTMLInputElement>(null);
  const query = useSearchParams();
  const editId = query.get("edit");
  const post = upload.editing ?? editable(posts, me.id, editId);
  const others: Post[] = [];
  const personal: Post[] = [];
  for (const item of posts) (item.people.includes(me.id) ? personal : others).push(item);
  const { news, open, viewer, onEdit } = useStories([...others, ...personal]);
  const day = selected ?? today;
  const list = posts.filter(item => item.date === day);

  const spread = useRef<HTMLDivElement>(null);
  const empty = !posts.length;
  useEffect(() => {
    if (!spread.current) return;
    const observer = new ResizeObserver(entries => {
      for (const { target, contentRect } of entries) {
        if (target instanceof HTMLElement) target.style.setProperty("--height", contentRect.height + "px");
      }
    });
    for (const column of spread.current.children) observer.observe(column);
    return () => observer.disconnect();
  }, [empty]);

  function close() {
    draft(undefined);
    if (editId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("edit");
      window.history.replaceState(null, "", url);
    }
  }

  function saved(post: Post, file: Blob | null) {
    if (initial || upload.editing) {
      draft(undefined);
      upload.onSaved(post, file);
    } else {
      move(post.date);
      refresh();
    }
  }

  function refresh() {
    close();
    upload.close();
  }

  const back = upload.editing ? upload.back : close;
  return (
    <div className={s.shell}>
      <Sidebar key={me.id + ":" + id} />
      <main className={s.page}>
        <header>
          <Link href={peopleHref(id)} className={s.people}>
            <h1 title={name}>{name}</h1>
            <span>
              {members.slice(0, 4).map(person => <Avatar key={person.id} person={person} size={23} />)}
              {t.dashboard.members(members.length)}
            </span>
          </Link>
          <Button disabled={busy} onClick={() => input.current?.click()}>{t.camera.upload}</Button>
          <input hidden ref={input} type="file" accept="image/*" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void capture(file);
          }} />
        </header>
        {error && <p role="alert">{error}</p>}
        {empty ? <EmptyGroup busy={busy} add={() => input.current?.click()} /> : (
          <div ref={spread} className={s.spread}>
            <Feed news={news} list={list} day={day} move={move} edit={onEdit} open={open} />
            <div className={s.annual}>
              <Year posts={posts} compact />
              <Album dashboard posts={posts} open={open} />
            </div>
          </div>
        )}
        {viewer}
        {(post || initial || upload.done) && (
          <Sheet open kind="bottom" title={upload.done ? t.camera.done : post ? t.edit : t.camera.upload}
            onClose={upload.done ? upload.close : back}>
            {upload.done ? <div className={s.receipt}>{upload.done}</div> :
              <Editor posts={posts} initial={initial} post={post} onBack={back}
                onDeleted={refresh} onSaved={saved} />}
          </Sheet>
        )}
      </main>
    </div>
  );
}
