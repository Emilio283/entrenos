import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { PostingError, useFailure } from "@/components/log/photo";
import { Writing } from "@/components/log/writing";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { shrink } from "@/lib/client/image";
import type { Post } from "@/lib/domain/posts";
import { joinWorkout } from "@/lib/client/workouts";
import styles from "./day.module.css";

export function Attach({ post, onAdded }: { post: Post; onAdded?: (id: string) => void }) {
  const { id, me } = useGroup();
  const { t } = useText();
  const router = useRouter();
  const failure = useFailure();
  const [selection, select] = useState<{ file: File; preview: string }>();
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
      const photo = await shrink(selection.file);
      const result = await joinWorkout(id, post.id, photo, once, note, me.id);
      const added = result.photos.find(item => item.by === me.id);
      if (added) onAdded?.(added.id);
      select(undefined);
      router.refresh();
    } catch (error) {
      fail(failure(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label className={styles.slot}>
        <Camera size={22} strokeWidth={1.75} aria-hidden />
        <input type="file" accept="image/*" aria-label={t.day.add} disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) select({ file, preview: URL.createObjectURL(file) });
            event.target.value = "";
            write(post.notes.find(n => n.by === me.id)?.text ?? "");
            setOnce(false);
            fail("");
          }} />
      </label>
      <Sheet kind="bottom" open={!!selection} title={t.day.add} onClose={() => !busy && select(undefined)}>
        {selection && <Image data-draft={me.id} unoptimized className={styles.preview} src={selection.preview} alt={t.day.mine} width={320} height={320} />}
        <Writing value={note} change={write} disabled={busy}/>
        <label className={styles.once}>
          <input type="checkbox" checked={once} disabled={busy} onChange={event => setOnce(event.target.checked)} />
          {t.post.once}
        </label>
        <PostingError error={error} />
        <Button disabled={busy} onClick={save}>{t.save}</Button>
      </Sheet>
    </>
  );
}
