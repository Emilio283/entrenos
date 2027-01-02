"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { afterBack } from "./track-back";

type Options = { keepDraft?: boolean; afterDraft?: boolean };

export function hasVisibleDraft() {
  const selector = "[data-draft]";
  const first = document.querySelector(selector);
  if (!first) return false;
  if (first.getClientRects().length) return true;
  return Array.from(document.querySelectorAll(selector)).some(node => node !== first && node.getClientRects().length > 0);
}

// When a refresh gets no answer, Next loads the whole page instead: an error page, and what was being written is lost.
export async function refreshIfReachable(refresh: () => void, options?: Options) {
  try {
    const answer = await fetch("/api/me/bell", { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (answer.status >= 500) return false;
  } catch {
    return false;
  }
  await afterBack(() => {
    if (options?.afterDraft && hasVisibleDraft()) {
      const observer = new MutationObserver(() => {
        if (hasVisibleDraft()) return;
        observer.disconnect();
        void refreshIfReachable(refresh, options);
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-draft", "style", "hidden"] });
      return;
    }
    if (!options?.keepDraft || !hasVisibleDraft()) refresh();
  });
  return true;
}

export function useRefresh(transition?: (run: () => void) => void) {
  const router = useRouter();
  return useCallback((options?: Options) => refreshIfReachable(() => {
    if (transition) transition(() => router.refresh());
    else router.refresh();
  }, options), [router, transition]);
}
