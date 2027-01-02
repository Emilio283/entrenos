import type { State } from "@/lib/domain/types";
import { groupsOf } from "@/lib/domain/visibility";
import { updateState } from "@/lib/state";
import { discard, Forbidden } from "./photos";

type Removal = { key: string; owner: string; photo: string; expires: number };
type Stored = State & { removedPortraits?: Removal[] };

export async function removeOrRestore(email: string, id: string, group: string, undo?: string) {
  const key = crypto.randomUUID();
  const saved: Stored = await updateState((state: Stored) => {
    const owner = state.people.find(p => p.id === id);
    if (!owner || owner.email?.toLowerCase() !== email || !groupsOf(state, email).some(g => g.id === group))
      throw new Forbidden();
    const pending = state.removedPortraits ?? [];
    if (pending.some(item => item.key === key)) return state;
    const last = pending.findLast(item => item.owner === id);
    let photo: string | null = null;
    let removedPortraits: Removal[];
    if (undo !== undefined) {
      if (owner.photo || !last || last.key !== undo || last.expires <= Date.now()) throw new Forbidden();
      photo = last.photo;
      removedPortraits = pending.filter(item => item !== last);
    } else {
      if (!owner.photo) throw new Forbidden();
      removedPortraits = [...pending, { key, owner: id, photo: owner.photo, expires: Date.now() + 12000 }];
    }
    return { ...state, removedPortraits, people: state.people.map(p => p === owner ? { ...p, photo } : p) };
  });
  return saved.removedPortraits?.find(item => item.key === key);
}

export async function expireRemovals() {
  let expired: Removal[] = [];
  const saved = await updateState((state: Stored) => {
    const pending = state.removedPortraits ?? [];
    const now = Date.now();
    expired = pending.filter(item => item.expires <= now);
    if (!expired.length) return state;
    return { ...state, removedPortraits: pending.filter(item => item.expires > now) };
  });
  for (const item of expired) {
    if (!saved.people.some(p => p.photo === item.photo)) await discard(item.photo);
  }
}
