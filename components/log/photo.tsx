import { Feedback } from "@/components/ui/feedback";
import { useRefusal } from "@/components/post/use-refusal";
import { useLayoutEffect, useRef, useState } from "react";
import { shrink } from "@/lib/client/image";
import type { PostPhoto } from "@/lib/domain/posts";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { WorkoutImage } from "@/components/post/workout-image";
import { RequestError, type Draft } from "@/lib/client/workouts";
import { useText } from "@/components/language";

export function useCapture(ready: (draft: Draft) => void, last?: string) {
  const { me } = useGroup();
  const { options } = useTypes();
  const failure = useFailure();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function capture(source: Blob | null | (() => Promise<Blob | null>)) {
    setBusy(true);
    setError("");
    try {
      const file = typeof source === "function" ? await source() : source;
      ready({
        id: crypto.randomUUID(), photo: file ? await shrink(file) : null,
        people: [me.id], once: false,
        type: options.find(option => option.id === last)?.id ?? options[0]?.id ?? "otro",
      });
    } catch (err) {
      setError(failure(err, true));
    } finally {
      setBusy(false);
    }
  }

  return { capture, busy, error };
}

export function useFailure() {
  const refused = useRefusal();
  const { t } = useText();
  return (error: unknown, image = false) => {
    if (error instanceof RequestError) {
      if (error.code === "already_attached") return t.day.attached;
      if (error.code === "signed_out") return t.login;
      if (error.code === "too_large") return t.camera.large;
      if (error.code === "wrong_account") return t.camera.wrongAccount;
      if (error.code === "forbidden") return t.camera.access;
      if (error.code === "photo_changed") return t.camera.photoChanged;
      if (error.code === "seen") return t.camera.locked;
      if (error.code === "invalid_photo") return t.camera.invalid;
    }
    return refused(error) ?? (image ? t.camera.invalid : t.saveFailed);
  };
}

export function PostingError({ error, reserve }: { error: string; reserve?: boolean }) {
  const { t } = useText();
  return <Feedback reserve={reserve}>{error === t.login
    ? <><a href="/api/auth/google" target="_blank" rel="noopener">{t.login}</a> {t.person.resume}</> : error}</Feedback>;
}

export function Photo({ file, photo, url: fallback, contain }: {
  file?: Blob | null; photo?: PostPhoto; url?: string; contain?: boolean;
}) {
  const { t } = useText();
  const layer = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!file || !layer.current) return;
    const objectUrl = URL.createObjectURL(file);
    layer.current.style.backgroundImage = `url("${objectUrl}")`;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  if (file) return <span ref={layer} aria-hidden style={{
    position: "absolute", inset: 0, backgroundSize: contain ? "contain" : "cover", backgroundRepeat: "no-repeat", backgroundPosition: "center",
  }}/>;
  if (photo?.once) return <span>{t.camera.once}</span>;
  return <WorkoutImage fill indicator photo={photo?.id} fallback={fallback} style={{ objectFit: contain ? "contain" : "cover" }} />;
}
