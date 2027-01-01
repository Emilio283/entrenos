import { useState } from "react";
import { useRouter } from "next/navigation";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { Button } from "@/components/ui/button";
import type { Post } from "@/lib/domain/posts";
import { RequestError, type Draft } from "@/lib/client/workouts";
import { submitDraft } from "./submit";
import { committed } from "./rules";
import s from "./log.module.css";

export function useSubmit(posts: Post[], onSaved: (post: Post, file: Blob | null) => void, discard: () => void) {
  const { id, me } = useGroup();
  const router = useRouter();
  const { t, t: { camera: c } } = useText();
  const [retry, setRetry] = useState<{ draft: Draft; target?: Post; attached: boolean }>();

  async function save(draft: Draft, target?: Post) {
    try {
      const saved = await submitDraft(id, me.id, draft, target?.id);
      onSaved(saved, retry ? null : draft.photo);
    } catch (err) {
      const code = err instanceof RequestError ? err.code : "network";
      if (!["network", "failed", "already_attached"].includes(code)) {
        setRetry(undefined);
        throw err;
      }
      setRetry({ draft, target, attached: code === "already_attached" });
      router.refresh();
    }
  }

  function recovery(busy: boolean, run: (action: () => Promise<void>) => void) {
    if (!retry) return null;
    const saved = committed(posts, retry.draft, me.id, retry.target?.id);
    return <fieldset className={s.editor} disabled={busy}>
      <p role="alert">{retry.attached ? c.attached : c.uncertain}</p>
      {saved ? <Button onClick={() => onSaved(saved, null)}>{c.viewSaved}</Button>
        : <Button onClick={() => retry.attached ? router.refresh()
          : run(() => save(retry.draft, retry.target))}>{t.retry}</Button>}
      <Button kind="quiet" onClick={discard}>{c.discard}</Button>
    </fieldset>;
  }

  return { save, recovery };
}
