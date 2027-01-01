"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useGroup } from "@/components/group/context";
import { Bell } from "@/components/bell/bell";
import { GroupHeader } from "@/components/group/header";
import { EmptyGroup } from "@/components/empty-group";
import { useText } from "@/components/language";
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

type Props = { posts: Post[]; welcome?: React.ReactNode };

export function Dashboard({ posts, welcome }: Props) {
  const { today, me } = useGroup();
  const { t } = useText();
  const [selected, move] = useState<string>();
  const [initial, draft] = useState<Draft>();
  const { capture, busy, error } = useCapture(draft, posts.find(item => item.mine)?.type);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const query = useSearchParams();
  const editId = query.get("edit");
  const post = posts.find(item => item.id === editId && (item.mine || item.photos.some(p => p.by === me.id)));
  const { news, open, viewer, onEdit } = useStories(posts);
  const day = selected ?? today;
  const list = posts.filter(item => item.date === day);

  const spread = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      for (const { target, contentRect } of entries) {
        if (target instanceof HTMLElement) target.style.setProperty("--height", contentRect.height + "px");
      }
    });
    for (const column of spread.current!.children) observer.observe(column);
    return () => observer.disconnect();
  }, []);

  function close() {
    draft(undefined);
    if (editId) {
      const url = new URL(window.location.href);
      url.searchParams.delete("edit");
      window.history.replaceState(null, "", url);
    }
  }

  function refresh() {
    close();
    router.refresh();
  }

  return (
    <main className={s.page}>
      <GroupHeader>
        <Bell />
        <Button disabled={busy} onClick={() => input.current?.click()}>{t.camera.upload}</Button>
        <input hidden ref={input} type="file" accept="image/*" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void capture(file);
        }} />
      </GroupHeader>
      {welcome}
      {error && <p role="alert">{error}</p>}
      {!posts.length ? <EmptyGroup busy={busy} add={() => input.current?.click()} /> : (
        <div ref={spread} className={s.spread}>
          <Feed news={news} list={list} day={day} move={move} edit={onEdit} open={open} />
          <div className={s.annual}>
            <Year posts={posts} compact />
            <Album dashboard posts={posts} open={open} />
          </div>
        </div>
      )}
      {viewer}
      {(post || initial) && (
        <Sheet open kind="bottom" title={post ? t.edit : t.camera.upload} onClose={close}>
          <Editor posts={posts} initial={initial} post={post} onBack={close}
            onDeleted={refresh} onSaved={(saved: Post) => { move(saved.date); refresh(); }} />
        </Sheet>
      )}
    </main>
  );
}
