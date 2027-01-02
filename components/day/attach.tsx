import { Feedback, Gone } from "@/components/ui/feedback";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { useFailure } from "@/components/log/photo";
import { Writing } from "@/components/log/writing";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useRefresh } from "@/components/ui/use-refresh";
import { shrink } from "@/lib/client/image";
import type { Post } from "@/lib/domain/posts";
import { RequestError, requestError } from "@/lib/client/workouts";
import styles from "./day.module.css";

export function Attach({ post, onAdded }: { post: Post; onAdded?: (id: string) => void }) {
  const { id, me } = useGroup();
  const { t } = useText();
  const refresh = useRefresh();
  const failure = useFailure();
  const [selection, select] = useState<{ id: string; file: File; preview: string; person: string }>();
  const ready = useRef<{ file: File; photo: Blob }>(undefined);
  const [login, signIn] = useState(false);
  const [note, write] = useState("");
  const [once, setOnce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");

  useEffect(() => {
    if (selection) return () => URL.revokeObjectURL(selection.preview);
  }, [selection]);

  async function save() {
    if (!selection || busy) return;
    setBusy(true);
    fail("");
    try {
      // Safari encodes the same photo differently each time, and the server knows a repeat by its bytes.
      if (ready.current?.file !== selection.file) ready.current = { file: selection.file, photo: await shrink(selection.file) };
      const query = new URLSearchParams({ post: post.id, person: selection.person });
      const body = new FormData();
      body.set("data", JSON.stringify({ id: selection.id, once, note }));
      body.set("photo", ready.current.photo);
      const result = await fetch(`/g/${encodeURIComponent(id)}/hoy/attach?${query}`, { method: "POST", body });
      if (!result.ok) throw await requestError(result);
      if (onAdded) {
        const updated: Post = await result.json();
        const added = updated.photos.find(photo => photo.by === selection.person);
        if (added) onAdded(added.id);
      }
      select(undefined);
      refresh();
    } catch (error) {
      if (error instanceof RequestError && error.code === "already_attached") fail(t.day.attached);
      else if (error instanceof RequestError && error.code === "signed_out") signIn(true);
      else if (error instanceof RequestError && error.code === "account_changed") fail(t.day.changed);
      else fail(failure(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label className={styles.slot}>
        <ImagePlus size={22} strokeWidth={1.75} aria-hidden />
        <input type="file" accept="image/*" aria-label={t.post.add} disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) select({ id: crypto.randomUUID(), file, person: me.id, preview: URL.createObjectURL(file) });
            event.target.value = "";
            write(post.notes.find(n => n.by === me.id)?.text ?? "");
            setOnce(false);
            signIn(false);
            fail("");
          }} />
      </label>
      <Sheet kind="bottom" open={!!selection} title={t.post.add} onClose={() => !busy && select(undefined)}>
        {error === t.workoutGone ? <Gone back={() => select(undefined)} /> : <>
          {selection && <Image data-draft={selection.person} data-hold={busy}
            data-leave={once ? t.ui.privatePhoto : note.trim() || t.post.add} unoptimized className={styles.preview} src={selection.preview} alt={t.day.mine} width={320} height={320} />}
          <Writing value={note} change={text => { fail(""); write(text); }} disabled={busy}/>
          <Switch large label={t.post.once} checked={once} disabled={busy} onChange={setOnce} />
          {login && <Button kind="quiet" onClick={() => window.open("/", "_blank", "noopener,noreferrer")}>{t.login}</Button>}
          <Feedback reserve>{error}</Feedback>
          <Button className={styles.savePhoto} busyLabel={busy ? t.camera.saving : undefined} onClick={save}>{login ? t.retry : t.save}</Button>
        </>}
      </Sheet>
    </>
  );
}
