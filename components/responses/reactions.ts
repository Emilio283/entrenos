import { useSyncExternalStore } from "react";
import type { Kind, Thread } from "@/lib/domain/responses";

type Choice = Kind | null;
const choices = new Map<string, Choice>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useChoice(key: string) {
  return useSyncExternalStore(subscribe, () => choices.get(key), () => undefined);
}

export function optimistic(reactions: Thread["reactions"], me: string, choice: Choice | undefined) {
  if (choice === undefined) return reactions;
  const next = reactions.filter(r => r.by !== me);
  if (choice) next.push({ by: me, at: "", kind: choice });
  return next;
}

export async function choose(key: string, choice: Choice, save: (kind: Choice) => Promise<unknown>) {
  const saving = choices.has(key);
  choices.set(key, choice);
  listeners.forEach(notify => notify());
  if (saving) return;
  try {
    let next: Choice | undefined = choice;
    while (next !== undefined) {
      await save(next);
      if (choices.get(key) === next) break;
      next = choices.get(key);
    }
  } finally {
    choices.delete(key);
    listeners.forEach(notify => notify());
  }
}
