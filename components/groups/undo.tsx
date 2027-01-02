"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useRefresh } from "@/components/ui/use-refresh";
import { undoGroup } from "@/app/g/[group]/admin/actions";
import { useText } from "../language";
import { useUndo } from "../ui/undo";

type Options = { returnToGroup?: boolean; message?: string; restored?: "share" | "inbox" };

export function useGroupUndo() {
  const offer = useUndo();
  const refresh = useRefresh();
  const router = useRouter();
  const { t: { groups: t } } = useText();
  return useCallback((token: string, { returnToGroup, message = t.saved, restored }: Options = {}) => {
    offer(message, async () => {
      const id = await undoGroup(token);
      if (!id) throw new Error(t.conflict);
      if (returnToGroup) router.replace("/g/" + id + "/admin?view=people");
      else refresh();
      if (restored) offer(restored === "share" ? t.resend : t.restored);
    });
  }, [offer, refresh, router, t]);
}

export function DepartureUndo({ token }: { token: string }) {
  const offer = useGroupUndo();
  const offered = useRef("");
  useEffect(() => {
    if (offered.current === token) return;
    offered.current = token;
    offer(token, { returnToGroup: true });
  }, [token, offer]);
  return null;
}
