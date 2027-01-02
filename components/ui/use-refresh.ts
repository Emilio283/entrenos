"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { afterBack } from "./track-back";

type Options = { keepDraft?: boolean; afterDraft?: boolean };

// When a refresh gets no answer, Next loads the whole page instead: an error page, and what was being written is lost.
export async function refreshIfReachable(refresh: () => void, options?: Options) {
  try {
    const answer = await fetch("/api/me/bell", { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (answer.status >= 500) return false;
  } catch {
    return false;
  }
  await afterBack(() => {
    if (options?.afterDraft && document.querySelector("[data-draft]")) {
      const observer = new MutationObserver(() => {
        if (document.querySelector("[data-draft]")) return;
        observer.disconnect();
        void refreshIfReachable(refresh, options);
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-draft"] });
      return;
    }
    if (!options?.keepDraft || !document.querySelector("[data-draft]")) refresh();
  });
  return true;
}

export function useRefresh() {
  const router = useRouter();
  return useCallback((options?: Options) => refreshIfReachable(() => router.refresh(), options), [router]);
}
