"use client";

import { useState } from "react";
import { LayoutGrid, Pencil, Trash2, UserMinus } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { canEdit } from "@/components/news/rules";
import { useText } from "@/components/language";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { useUndo } from "@/components/ui/undo";
import { useRefresh } from "@/components/ui/use-refresh";
import { leaveWorkout, rejoinWorkout, removeWorkout } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { useRefusal } from "./use-refusal";
import { RemoveSheet } from "./remove-sheet";
import styles from "./post-menu.module.css";

export type PostMenuProps = { post: Post; onEdit?: () => void; onGroups?: () => void; onRemoved?: () => void };

export function PostMenu({ post, onEdit, onGroups, onRemoved }: PostMenuProps) {
  const { id, me } = useGroup();
  const refresh = useRefresh();
  const { t } = useText();
  const offer = useUndo();
  const refused = useRefusal();
  const [status, setStatus] = useState<"idle" | "confirm" | "busy" | "failed">("idle");
  const busy = status === "busy";

  async function remove() {
    if (busy) return;
    setStatus("busy");
    try {
      if (post.mine) await removeWorkout(id, post.id);
      else {
        await leaveWorkout(id, post.id);
        offer(t.post.left, async () => {
          await rejoinWorkout(id, post.id);
          refresh();
        });
      }
      setStatus("idle");
      onRemoved?.();
      refresh();
    } catch (error) {
      const message = refused(error);
      if (message) offer(message);
      setStatus(message ? "idle" : "failed");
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
        <RemoveSheet mine={post.mine} busy={busy} failed={status === "failed"}
          onRemove={remove} onClose={() => { if (!busy) setStatus("idle"); }} />
      )}
    </>
  );
}
