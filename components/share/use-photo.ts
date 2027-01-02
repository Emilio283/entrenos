import { useEffect, useState } from "react";
import { photoUrl } from "@/lib/client/workouts";

type Photo = { id: string; url?: string; file?: File; retry?: () => void };

export function downloadPhoto(id: string, setPhoto: (photo?: Photo) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let url: string | undefined;
  async function load() {
    try {
      const response = await fetch(photoUrl(id), { signal });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (signal.aborted) return;
      if (!blob.type.startsWith("image/")) throw new Error();
      const file = new File([blob], "entrenos.jpg", { type: blob.type });
      url = URL.createObjectURL(file);
      setPhoto({ id, url, file });
    } catch {
      if (!signal.aborted) setPhoto({ id, retry() { setPhoto(); void load(); } });
    }
  }
  void load();
  return () => {
    controller.abort();
    if (url) URL.revokeObjectURL(url);
  };
}

export function usePhoto(id?: string) {
  const [photo, setPhoto] = useState<Photo>();
  useEffect(() => {
    if (id) return downloadPhoto(id, setPhoto);
  }, [id]);
  return photo?.id === id ? photo : undefined;
}
