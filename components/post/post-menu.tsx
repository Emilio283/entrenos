"use client";

import { ActivityRetry, LeaveNetworkError } from "./activity-retry";
import { Feedback } from "@/components/ui/feedback";
import { useContext, useState } from "react";
import { LayoutGrid, Pencil, Trash2, UserMinus } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { canEdit } from "@/components/news/rules";
import { useText } from "@/components/language";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { Undo, type Revert } from "@/components/ui/undo";
import { useRefresh } from "@/components/ui/use-refresh";
import { lostAnswer, leaveWorkout, rejoinWorkout, removeWorkout } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { useDeleteConfirmation } from "./remove-sheet";
import { useRefusal } from "./use-refusal";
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
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");
  const activity = useContext(LeaveNetworkError);
  const busy = status === "busy";

  const confirm = useDeleteConfirmation(busy, refusal);

  async function remove() {
    if (busy) return false;
    activity?.[1](false);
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
      if (!post.mine) activity?.[1](lostAnswer(error));
      setRefusal(refused(error));
      setStatus("failed");
      if (post.mine) throw error;
    }
  }

  const items: MenuItem[] = [];
  if (onEdit && canEdit(post, me.id)) items.push({ label: t.edit, icon: Pencil, onSelect: onEdit });
  if (post.mine) {
    if (onGroups) items.push({ label: t.post.groups, icon: LayoutGrid, onSelect: onGroups });
    items.push({ label: t.delete, icon: Trash2, onSelect: remove, confirm });
  } else if (post.people.includes(me.id)) {
    items.push({ label: t.post.leave, icon: UserMinus, onSelect: remove });
  }
  if (!items.length) return null;
  if (!post.mine && busy) return <IconButton icon={UserMinus} label={t.post.leave} busyLabel={t.camera.saving} />;
  return (
    <div className={styles.trigger}>
      <Menu label={t.post.options} items={items} />
      {!post.mine && status === "failed" && (
        <div className={styles.error} data-draft={!!refusal || undefined}>
          {refusal ? <><Feedback>{refusal}</Feedback><Button kind="quiet" onClick={() => setStatus("idle")}>{t.close}</Button></>
            : <ActivityRetry action="leave" retry={remove} />}
        </div>
      )}
    </div>
  );
}
