"use client";

import { useRouter } from "next/navigation";
import { afterBack } from "./track-back";

// When a refresh gets no answer, Next loads the whole page instead: an error page, and what was being written is lost.
export async function refreshIfReachable(refresh: () => void) {
  try {
    await fetch("/manifest.webmanifest", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch {
    return;
  }
  await afterBack(refresh);
}

export function useRefresh() {
  const router = useRouter();
  return () => void refreshIfReachable(() => router.refresh());
}
