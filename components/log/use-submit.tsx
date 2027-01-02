import { Feedback } from "@/components/ui/feedback";
import { useState } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { Button } from "@/components/ui/button";
import type { Post } from "@/lib/domain/posts";
import type { Draft } from "@/lib/client/workouts";
import { saveRecovery, submitDraft } from "./submit";
import { committed } from "./rules";
import s from "./log.module.css";

export function useSubmit(posts: Post[], onSaved: (post: Post, file: Blob | null) => void, discard: () => void) {
  const { id, me } = useGroup();
  const refresh = useRefresh();
  const { t } = useText();
  const c = t.camera;
  const [retry, setRetry] = useState<{ draft: Draft; target?: Post; attached: boolean }>();

  async function save(draft: Draft, target?: Post) {
    try {
      const saved = await submitDraft(id, me.id, draft, target?.id, target?.date);
      onSaved(saved, retry ? null : draft.photo);
    } catch (err) {
      const mode = saveRecovery(err);
      if (mode === "error" || mode === "login") {
        setRetry(undefined);
        throw err;
      }
      setRetry({ draft, target, attached: mode === "attached" });
    }
  }

  function recovery(busy: boolean, run: (action: () => Promise<void>) => void) {
    if (!retry) return null;
    const saved = committed(posts, retry.draft, me.id, retry.target?.id);
    return <fieldset data-draft={me.id} className={s.editor} data-hold={busy} disabled={busy}>
      <Feedback>{retry.attached ? c.attached : c.uncertain}</Feedback>
      {saved ? <Button onClick={() => onSaved(saved, null)}>{c.viewSaved}</Button>
        : <Button busyLabel={busy ? c.saving : undefined} onClick={() => retry.attached ? refresh()
          : run(() => save(retry.draft, retry.target))}>{t.retry}</Button>}
      <Button kind="quiet" onClick={discard}>{c.discard}</Button>
    </fieldset>;
  }

  return { save, recovery };
}
