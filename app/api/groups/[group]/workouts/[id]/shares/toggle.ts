import { createHash } from "node:crypto";
import { changeShare } from "@/lib/domain/share";
import type { Share, State } from "@/lib/domain/types";

type Removal = { by: string; id: string; share: Share; version: string; expires: number };

export function toggleShare(state: State & { removals?: Removal[] }, source: string, id: string,
  by: string, target: string, on: boolean) {
  const next = changeShare(state, source, id, by, target, on);
  if (next === state) return state;
  const before = state.workouts.find(w => w.id === id)!;
  const after = next.workouts.find(w => w.id === id)!;
  const group = state.groups.find(g => g.id === target);
  const version = createHash("sha256").update(JSON.stringify([
    { ...before, shares: undefined }, group?.people,
  ])).digest("hex");
  const now = Date.now();
  const active = state.removals?.filter(r => r.expires > now) ?? [];
  const matches = (r: Removal) => r.id === id && r.share.group === target;
  const removals = active.filter(r => !matches(r));
  if (on) {
    const old = active.find(r => matches(r) && r.by === by && r.version === version);
    if (old) after.shares = after.shares.map(s => s.group === target ? old.share : s);
  } else {
    const share = before.shares.find(s => s.group === target)!;
    removals.push({ by, id, share, version, expires: now + 180_000 });
  }
  return { ...next, removals };
}
