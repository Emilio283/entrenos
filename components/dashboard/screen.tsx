"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { useGroup } from "@/components/group/context";
import { GroupHeader } from "@/components/group/header";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { Editor } from "@/components/log/editor";
import { prepare, useFailure } from "@/components/log/photo";
import { useStories } from "@/components/news/viewer";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { Album } from "./album";
import { Feed, type Social } from "./feed";
import { Year } from "./year";
import s from "./dashboard.module.css";

type Props = { posts: Post[] } & Social;

const desktop = "(min-width: 900px)";

function subscribe(update: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function Dashboard(props: Props) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(desktop).matches, () => true);
  return wide ? <Desktop {...props} /> : null;
}

function Desktop({ posts, Bell, Responses }: Props) {
  const { today, me } = useGroup();
  const { t } = useText();
  const { options } = useTypes();
  const [selected, move] = useState<string>();
  const [initial, draft] = useState<Draft>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const failure = useFailure();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const query = useSearchParams();
  const editId = query.get("edit");
  const post = posts.find(item => item.id === editId && item.mine);
  const { news, open, viewer, onEdit } = useStories(posts);
  const day = selected ?? today;
  const list = posts.filter(item => item.date === day);

  async function upload(file: File) {
    wait(true);
    fail("");
    try {
      const photo = await prepare(file);
      const last = posts.find(item => item.mine)?.type;
      draft({
        id: crypto.randomUUID(), photo, people: [me.id], once: false,
        type: options.find(option => option.id === last)?.id ?? options[0]?.id ?? "otro",
      });
    } catch (error) {
      fail(failure(error, true));
    } finally {
      wait(false);
    }
  }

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
        {Bell && <Bell />}
        <Button disabled={busy} onClick={() => input.current?.click()}>{t.dashboard.upload}</Button>
        <input hidden ref={input} type="file" accept="image/*" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }} />
      </GroupHeader>
      {error && <p role="alert">{error}</p>}
      <div className={s.spread} data-stack={list.length < 2 || list.length > (Responses ? 3 : 5) || news.length > 3}>
        <Feed Responses={Responses} news={news} list={list} day={day} move={move} edit={onEdit} open={open} />
        <Year posts={posts} />
      </div>
      <Album posts={posts} open={open} />
      {viewer}
      {(post || initial) && (
        <Sheet open kind="bottom" title={post ? t.edit : t.dashboard.upload} onClose={close}>
          <Editor posts={posts} initial={initial} post={post} onBack={close}
            onDeleted={refresh} onSaved={(saved: Post) => { move(saved.date); refresh(); }} />
        </Sheet>
      )}
    </main>
  );
}
