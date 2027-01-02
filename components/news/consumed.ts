import { useSyncExternalStore } from "react";

const consumed = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function markConsumed(me: string, id: string) {
  consumed.add(JSON.stringify([me, id]));
  listeners.forEach(listener => listener());
}

export function useConsumed(me: string, id?: string) {
  return useSyncExternalStore(subscribe, () => !!id && consumed.has(JSON.stringify([me, id])), () => false);
}

export function useAllConsumed(me: string, ids: string[]) {
  const all = () => ids.every(id => consumed.has(JSON.stringify([me, id])));
  return useSyncExternalStore(subscribe, all, all);
}
