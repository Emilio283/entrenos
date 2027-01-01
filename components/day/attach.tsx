import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { prepare, useFailure } from "@/components/log/photo";
import { joinWorkout, RequestError } from "@/lib/client/workouts";
import styles from "./day.module.css";

export function Attach({ postId }: { postId: string }) {
  const { id } = useGroup();
  const { t } = useText();
  const router = useRouter();
  const failure = useFailure();
  const [selection, select] = useState<{ file: File; preview: string }>();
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
      const photo = await prepare(selection.file);
      await joinWorkout(id, postId, photo, once);
      select(undefined);
      router.refresh();
    } catch (error) {
      if (error instanceof RequestError && error.code === "already_attached") fail(t.day.attached);
      else if (error instanceof RequestError && error.code === "signed_out") fail(t.login);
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
            if (file) select({ file, preview: URL.createObjectURL(file) });
            event.target.value = "";
            setOnce(false);
            fail("");
          }} />
      </label>
      <Sheet kind="bottom" open={!!selection} title={t.post.add} onClose={() => !busy && select(undefined)}>
        {selection && <Image unoptimized className={styles.preview} src={selection.preview} alt={t.day.mine} width={320} height={320} />}
        <label className={styles.once}>
          <input type="checkbox" checked={once} disabled={busy} onChange={event => setOnce(event.target.checked)} />
          {t.post.once}
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy} onClick={save}>{t.save}</Button>
      </Sheet>
    </>
  );
}
