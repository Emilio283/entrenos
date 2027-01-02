import { useEffect, useState } from "react";
import { photoUrl } from "@/lib/client/workouts";

export function usePhoto(id?: string) {
  const [photo, setPhoto] = useState<{ id: string; url?: string; file?: File }>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    fetch(photoUrl(id), { signal }).then(async response => {
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (signal.aborted) return;
      if (!blob.type.startsWith("image/")) throw new Error();
      const file = new File([blob], "entrenos.jpg", { type: blob.type });
      url = URL.createObjectURL(file);
      setPhoto({ id, url, file });
    }).catch(() => {
      if (!signal.aborted) setPhoto({ id });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return photo?.id === id ? photo : undefined;
}
