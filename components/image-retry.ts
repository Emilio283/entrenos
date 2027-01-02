"use client";

import { createContext, useContext, useEffect, useEffectEvent, useState } from "react";

export const ImagePage = createContext(true);
export const MissingImages = createContext<Set<string> | null>(null);

export function rememberMissing(missing: Set<string>, src: string, request?: string) {
  if (typeof location === "undefined") return;
  const url = new URL(request || src, location.href);
  const entry = performance.getEntriesByName(url.href, "resource").at(-1) as PerformanceResourceTiming | undefined;
  function check(status: number) {
    if (status === 403 || status === 404) missing.add(src);
  }
  if (entry?.responseStatus !== undefined) return check(entry.responseStatus);
  if (navigator.onLine && url.origin === location.origin) {
    void fetch(url.href, { method: "HEAD" }).then(response => check(response.status)).catch(() => {});
  }
}

export function useImageRetry(failed: boolean, retry: () => void) {
  const visible = useContext(ImagePage);
  const again = useEffectEvent(() => {
    if (failed && !document.hidden) retry();
  });
  useEffect(() => {
    if (visible) again();
  }, [visible]);
  useEffect(() => {
    if (!visible || !failed) return;
    window.addEventListener("online", again);
    window.addEventListener("pageshow", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("online", again);
      window.removeEventListener("pageshow", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [visible, failed]);
}

export function useFailedImages() {
  const shared = useContext(MissingImages);
  const [missing] = useState(() => shared ?? new Set<string>());
  const [failed, setFailed] = useState<string[]>([]);
  useImageRetry(failed.some(src => !missing.has(src)), () => setFailed([]));
  return {
    failed: (src: string) => missing.has(src) || failed.includes(src),
    fail(src: string, image?: HTMLImageElement) {
      rememberMissing(missing, src, image?.currentSrc || image?.src);
      setFailed(old => [...old, src]);
    },
  };
}
