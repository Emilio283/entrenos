"use client";

import { Feedback } from "@/components/ui/feedback";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useGroup } from "@/components/group/context";
import { DashboardNotice } from "../bell/bell";
import { PeopleLink } from "../group/people-link";
import { EmptyGroup } from "@/components/empty-group";
import { useText } from "@/components/language";
import { Done } from "@/components/log/done";
import { editable } from "@/components/news/rules";
import { Editor } from "@/components/log/editor";
import { useCapture } from "@/components/log/photo";
import { useStories } from "@/components/news/viewer";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useRefresh } from "@/components/ui/use-refresh";
import { Resume, useWorkoutDraft } from "@/components/log/draft";
import type { Post } from "@/lib/domain/posts";
import { Album } from "@/components/gallery/album";
import { DayNavigation } from "@/components/day/date";
import { Feed } from "./feed";
import { Year } from "@/components/year/year";
import s from "./dashboard.module.css";

type Props = { posts: Post[]; welcome?: React.ReactNode; people?: React.ReactNode };

export function useUpload(posts: Post[], move: (date: string) => void) {
  const refresh = useRefresh();
  const [saved, setSaved] = useState<{ post: Post; file: Blob | null }>();
  const [editing, edit] = useState(false);

  function close() {
    edit(false);
    setSaved(undefined);
    refresh();
  }

  function onSaved(post: Post, file: Blob | null) {
    move(post.date);
    edit(false);
    setSaved({ post, file });
    refresh();
  }

  const done = saved && !editing ? <Done {...saved} posts={posts}
    onEdit={() => edit(true)} onClose={close} /> : undefined;
  return { done, onSaved, close, editing: editing ? saved?.post : undefined, back: () => edit(false) };
}

export function Dashboard({ posts, welcome, people }: Props) {
  const { today, me } = useGroup();
  const { t } = useText();
  const [selected, move] = useState<string>();
  const upload = useUpload(posts, move);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useWorkoutDraft(posts, writing);
  const { capture, busy, error } = useCapture(next => {
    setDraft(next);
    setWriting(true);
  }, posts.find(item => item.mine)?.type);
  const input = useRef<HTMLInputElement>(null);
  const query = useSearchParams();
  const editId = query.get("edit");
  const post = upload.editing ?? editable(posts, me.id, editId);
  const initial = writing && !post ? draft : undefined;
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
  }, []);

  function close() {
    setWriting(false);
    if (editId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("edit");
      window.history.replaceState(null, "", url);
    }
  }

  function saved(post: Post, file: Blob | null) {
    if (initial || upload.editing) {
      if (initial) setDraft();
      setWriting(false);
      upload.onSaved(post, file);
    } else {
      move(post.date);
      refresh();
    }
  }

  function refresh() {
    if (initial) setDraft();
    close();
    upload.close();
  }

  const back = upload.editing ? upload.back : close;
  return (
    <main className={s.page}>
      <header>
        <PeopleLink />
        {draft ? <Resume draft={draft} resume={() => setWriting(true)} discard={() => setDraft()}/> :
          <Button disabled={busy} onClick={() => input.current?.click()}>{t.camera.upload}</Button>}
        <input hidden ref={input} type="file" accept="image/*" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void capture(file);
        }} />
      </header>
      <DashboardNotice />
      {welcome}
      {error && <Feedback>{error}</Feedback>}
      <div ref={spread} className={s.spread}>
        {empty ? <section className={s.daily}>
          <DayNavigation latest={posts[0]?.date} date={day} select={move} compact />
          <EmptyGroup busy={busy || !!draft} add={() => input.current?.click()} />
        </section> : <Feed latest={posts[0]?.date} news={news} list={list} day={day} move={move} edit={onEdit} open={open} />}
        <div className={s.annual}>
          <Year posts={posts} compact />
          {empty ? <section className={s.noPhotos}><h2>{t.gallery.title}</h2><small>{t.groups.noPhotos}</small></section> :
            <Album news={news} dashboard posts={posts} open={open} />}
          {people}
        </div>
      </div>
      {viewer}
      <Sheet open={!!(post || initial || upload.done)} kind="bottom"
        title={upload.done ? t.camera.done : post ? t.edit : t.camera.upload}
        onClose={upload.done ? upload.close : back}>
        {upload.done ? <div className={s.receipt}>{upload.done}</div> : post || initial ?
          <Editor posts={posts} initial={initial} post={post} onDraft={setDraft} onBack={back}
            onDeleted={refresh} onSaved={saved} /> : null}
      </Sheet>
    </main>
  );
}
