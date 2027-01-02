"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { undoGroup } from "@/app/g/[group]/admin/actions";
import { useRefresh } from "@/components/ui/use-refresh";
import { useText } from "../language";
import { Undo } from "../ui/undo";
import styles from "./groups.module.css";

async function revert(token: string) {
  const id = await undoGroup(token);
  if (!id) throw new Error("conflict");
  return id;
}

export function useGroupUndo() {
  const refresh = useRefresh();
  return useCallback((token: string) => async () => {
    await revert(token);
    await refresh();
  }, [refresh]);
}

export function DepartureUndo({ token, name, deleted }: { token: string; name: string; deleted: boolean }) {
  const router = useRouter();
  const { t: { groups: t } } = useText();
  const [closed, close] = useState(false);
  if (closed) return null;
  return <div className={styles.departure}>
    <Undo text={deleted ? t.deletedGroup(name) : t.leftGroup(name)} close={() => close(true)}
      undo={async () => router.replace("/g/" + await revert(token) + "/admin?view=people")} />
  </div>;
}
