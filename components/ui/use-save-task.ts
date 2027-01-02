"use client";

import { useReducer, useTransition } from "react";
import { useRefresh } from "./use-refresh";

export function useSaveTask() {
  const [requests, count] = useReducer((n: number, delta: number) => n + delta, 0);
  const [refreshing, transition] = useTransition();
  const refresh = useRefresh(transition);

  async function start(work: () => Promise<void>) {
    count(1);
    try {
      await work();
    } finally {
      count(-1);
    }
  }

  return { busy: requests > 0 || refreshing, start, refresh };
}
