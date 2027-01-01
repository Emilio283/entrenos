"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, Pencil, Trash2, UserMinus } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { useUndo } from "@/components/ui/undo";
import { leaveWorkout, rejoinWorkout, removeWorkout } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import styles from "./post-menu.module.css";

export type PostMenuProps = { post: Post; onEdit?: () => void; onGroups?: () => void; onRemoved?: () => void };

export function PostMenu({ post, onEdit, onGroups, onRemoved }: PostMenuProps) {
  const { id, me } = useGroup();
  const { t } = useText();
  const offer = useUndo();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (busy || (post.mine && !window.confirm(t.post.confirm))) return;
    setBusy(true);
    try {
      if (post.mine) await removeWorkout(id, post.id);
      else {
        await leaveWorkout(id, post.id);
        offer(t.post.left, async () => {
          try {
            await rejoinWorkout(id, post.id);
            router.refresh();
          } catch {
            window.alert(t.saveFailed);
          }
        });
      }
      onRemoved?.();
      router.refresh();
    } catch {
      window.alert(t.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  const items: MenuItem[] = [];
  if (post.mine) {
    if (onEdit) items.push({ label: t.edit, icon: Pencil, onSelect: onEdit });
    if (onGroups) items.push({ label: t.post.groups, icon: LayoutGrid, onSelect: onGroups });
    items.push({ label: t.delete, icon: Trash2, onSelect: remove });
  } else if (post.people.includes(me.id)) {
    items.push({ label: t.post.leave, icon: UserMinus, onSelect: remove });
  }
  const menu = <Menu label={t.post.options} items={items} />;
  return post.mine || !items.length ? menu : <div className={styles.leave}>{menu}</div>;
}
