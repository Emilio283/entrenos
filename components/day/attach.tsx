import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { shrink } from "@/lib/client/image";
import { joinWorkout } from "@/lib/client/workouts";
import styles from "./day.module.css";

export function Attach({ postId }: { postId: string }) {
  const { id } = useGroup();
  const { t } = useText();
  const router = useRouter();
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
    let photo: Blob | undefined;
    try {
      photo = await shrink(selection.file);
      await joinWorkout(id, postId, photo, once);
      select(undefined);
      router.refresh();
    } catch {
      fail(photo ? t.saveFailed : t.day.imageError);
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
            setOnce(false);
            fail("");
          }} />
      </label>
      <Sheet kind="bottom" open={!!selection} title={t.day.add} onClose={() => !busy && select(undefined)}>
        {selection && <Image unoptimized className={styles.preview} src={selection.preview} alt={t.day.mine} width={320} height={320} />}
        <label className={styles.once}>
          <input type="checkbox" checked={once} disabled={busy} onChange={event => setOnce(event.target.checked)} />
          {t.day.once}
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy} onClick={save}>{t.save}</Button>
      </Sheet>
    </>
  );
}
