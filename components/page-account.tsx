"use client";

import { useEffect, useLayoutEffect } from "react";
import { watchLayerHistory } from "./ui/track-back";
import { pageFetch } from "@/lib/client/page-fetch";
import { hasVisibleDraft, useRefresh } from "./ui/use-refresh";

export function PageAccount({ account }: { account: string }) {
  const refresh = useRefresh();
  useEffect(watchLayerHistory, []);
  useLayoutEffect(() => {
    if (!account) return;
    const original = window.fetch;
    let edited: HTMLElement | undefined;
    function track(event: Event) {
      if (event.target instanceof HTMLElement && event.target.matches('input[type="text"], textarea')) edited = event.target;
    }
    document.addEventListener("input", track, true);
    let active = true;
    let pending = false;
    window.fetch = pageFetch(original.bind(window), account, probe => {
      if (!active) return false;
      const draft = hasVisibleDraft();
      if (!draft && edited?.getClientRects().length) return true;
      if (pending || probe) return draft;
      pending = true;
      void refresh({ afterDraft: true }).finally(() => { pending = false; });
      return draft;
    });
    return () => {
      document.removeEventListener("input", track, true);
      active = false;
      window.fetch = original;
    };
  }, [account, refresh]);
  return null;
}
