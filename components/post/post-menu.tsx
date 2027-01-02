"use client";

import { useState } from "react";
import { LayoutGrid, Pencil, Trash2, UserMinus } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { canEdit } from "@/components/news/rules";
import { useText } from "@/components/language";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Undo, type Revert } from "@/components/ui/undo";
import { useRefresh } from "@/components/ui/use-refresh";
import { leaveWorkout, rejoinWorkout, removeWorkout } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { useRefusal } from "./use-refusal";
import { RemoveSheet } from "./remove-sheet";
import styles from "./post-menu.module.css";

export type PostMenuProps = { post: Post; onEdit?: () => void; onGroups?: () => void; onRemoved?: () => void; onLeft: (undo: Revert) => void };

export function useLeft(post?: string) {
  const [left, set] = useState<{ post?: string; undo: Revert }>();
  return {
    onLeft: (undo: Revert) => set({ post, undo: async () => {
      await undo();
      set(undefined);
    } }),
    undo: left?.post === post && left && <Undo undo={left.undo} close={() => set(undefined)} />,
  };
}

export function PostMenu({ post, onEdit, onGroups, onRemoved, onLeft }: PostMenuProps) {
  const { id, me } = useGroup();
  const refresh = useRefresh();
  const { t } = useText();
  const refused = useRefusal();
  const [refusal, setRefusal] = useState<string>();
  const [status, setStatus] = useState<"idle" | "confirm" | "busy" | "failed">("idle");
  const busy = status === "busy";

  async function remove() {
    if (busy) return;
    setStatus("busy");
    try {
      if (post.mine) {
        await removeWorkout(id, post.id);
        onRemoved?.();
      } else {
        await leaveWorkout(id, post.id);
        onLeft(async () => {
          await rejoinWorkout(id, post.id);
          await refresh();
        });
      }
      setStatus("idle");
      refresh();
    } catch (error) {
      setRefusal(refused(error));
      setStatus("failed");
    }
  }

  const items: MenuItem[] = [];
  if (onEdit && canEdit(post, me.id)) items.push({ label: t.edit, icon: Pencil, onSelect: onEdit });
  if (post.mine) {
    if (onGroups) items.push({ label: t.post.groups, icon: LayoutGrid, onSelect: onGroups });
    items.push({ label: t.delete, icon: Trash2, onSelect: () => setStatus("confirm") });
  } else if (post.people.includes(me.id)) {
    items.push({ label: t.post.leave, icon: UserMinus, onSelect: remove });
  }
  const menu = <Menu label={t.post.options} items={items} />;
  return (
    <>
      {post.mine || !items.length ? menu : <div className={styles.leave}>{menu}</div>}
      {(status === "failed" || (post.mine && status !== "idle")) && (
        <RemoveSheet mine={post.mine} busy={busy} failed={status === "failed"} refusal={refusal}
          onRemove={remove} onClose={() => { if (!busy) setStatus("idle"); }} />
      )}
    </>
  );
}
