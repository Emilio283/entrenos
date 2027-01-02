"use client";

import { useRouter } from "next/navigation";
import { useEffect, useReducer } from "react";
import { afterBack } from "./track-back";

// Refreshes after the panel that closes in the same update has left the history.
export function useRefresh() {
  const router = useRouter();
  const [asked, ask] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (asked) void afterBack(() => router.refresh());
  }, [asked, router]);
  return ask;
}
