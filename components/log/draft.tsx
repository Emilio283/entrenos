import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { draftKey, readDraft, storeDraft, watchDraft } from "@/lib/client/drafts";
import type { Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { useGroup } from "../group/context";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { Photo } from "./photo";
import s from "./log.module.css";

export function useWorkoutDraft(posts: Post[], writing: boolean) {
  const { id, me } = useGroup();
  const key = draftKey(id, me.id);
  const [current, setCurrent] = useState<{ key: string; value?: Draft }>();
  const draft = current?.key === key ? current.value : undefined;
  useEffect(() => {
    if (current?.key === key) return;
    const value = readDraft(key);
    const saved = value && posts.some(post => post.id === value.id && post.mine);
    if (saved) storeDraft(key);
    queueMicrotask(() => setCurrent({ key, value: saved ? undefined : value }));
  }, [key, current, posts]);

  useEffect(() => {
    if (!draft || writing) return;
    return watchDraft(draft, () => {
      setCurrent(item => item?.value === draft ? { key } : item);
    });
  }, [key, draft, writing]);

  function change(value?: Draft) {
    storeDraft(key, value, draft);
    setCurrent({ key, value });
  }
  return [draft, change] as const;
}

export function Resume({ draft, resume, discard, className = s.resume }: {
  draft: Draft; resume: () => void; discard: () => void; className?: string;
}) {
  const { me } = useGroup();
  const { t: { camera: c } } = useText();
  return <div data-draft={me.id} className={className}>
    <button data-press="" onClick={resume}>
      {draft.photo && <span><Photo file={draft.photo}/></span>}
      {c.resume}
    </button>
    <IconButton icon={X} label={c.discard} onClick={discard}/>
  </div>;
}
