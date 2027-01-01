"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { undoGroup } from "@/app/g/[group]/admin/actions";
import { useText } from "../language";
import { useUndo } from "../ui/undo";

export function useGroupUndo() {
  const offer = useUndo();
  const router = useRouter();
  const { t: { groups: t } } = useText();
  return useCallback((token: string, returnToGroup = false, message = t.saved) => {
    offer(message, async () => {
      const id = await undoGroup(token);
      if (!id) throw new Error(t.conflict);
      if (returnToGroup) router.replace("/g/" + id + "/admin?view=people");
      else router.refresh();
    });
  }, [offer, router, t]);
}

export function DepartureUndo({ token }: { token: string }) {
  const offer = useGroupUndo();
  const offered = useRef("");
  useEffect(() => {
    if (offered.current === token) return;
    offered.current = token;
    offer(token, true);
  }, [token, offer]);
  return null;
}
