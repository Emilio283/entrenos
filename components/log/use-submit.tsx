import { useState } from "react";
import { useRouter } from "next/navigation";
import { useGroup } from "@/components/group/context";
import type { Post } from "@/lib/domain/posts";
import type { Draft } from "@/lib/client/workouts";
import { saveRecovery, submitDraft } from "./submit";

export function useSubmit(onSaved: (post: Post, file: Blob | null) => void) {
  const { id, me } = useGroup();
  const router = useRouter();
  const [retry, setRetry] = useState<{ draft: Draft; target?: Post; attached: boolean }>();

  async function save(draft: Draft, target?: Post) {
    try {
      const saved = await submitDraft(id, me.id, draft, target?.id);
      onSaved(saved, retry ? null : draft.photo);
    } catch (err) {
      const mode = saveRecovery(err);
      if (mode === "error" || mode === "login") {
        setRetry(undefined);
        throw err;
      }
      setRetry({ draft, target, attached: mode === "attached" });
      if (mode !== "retry") router.refresh();
    }
  }

  return { save, retry };
}
