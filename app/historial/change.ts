import type { State } from "@/lib/domain/types";
import { departure, restore } from "@/app/api/groups/[group]/workouts/undo";
import { canLog } from "@/lib/domain/group-types";
import { syncResponses } from "@/lib/domain/responses";
import { personalType } from "@/app/api/groups/[group]/workouts/personal";
import { workoutsIn } from "@/lib/domain/visibility";
import { leaveWorkout } from "@/lib/domain/workouts";
import { formerGroups } from "./history";

type Change = {
  key: string; by: string; group: string; id: string; created: string; expires: number;
  previous: string; type: string | null; solo?: boolean; split?: string;
};
type HistoryState = State & { pastChanges?: Change[] };

export function pastId(state: HistoryState, by: string, group: string, id: string, type: string | null) {
  if (type === null || state.workouts.some(w => w.id === id && w.people.includes(by))) return id;
  return state.pastChanges?.find(c => c.by === by && c.group === group && c.id === id && c.type === type)?.split ?? id;
}

export function changePast(state: HistoryState, by: string, group: string, id: string,
  type: string | null, key: string, now = Date.now()): HistoryState {
  const origin = formerGroups(state, by).find(g => g.id === group);
  const target = pastId(state, by, group, id, type);
  const old = state.workouts.find(w => w.id === target);
  if (!origin || !old || !workoutsIn(state, group).some(w => w.id === target && w.people.includes(by)) || (type !== null && !canLog(origin, type))) throw new Error("forbidden");
  if (old.type === type) return state;
  if (target !== id) throw new Error("conflict");
  const change: Change = { key, by, group, id, created: old.createdAt, expires: now + 30_000, previous: old.type, type };
  const pastChanges = [...(state.pastChanges ?? []).filter(c => c.expires > now && c.id !== id), change];
  if (type !== null) {
    if (old.people.length > 1) change.split = crypto.randomUUID();
    const workouts = personalType(state.workouts, old, by, type, change.split ?? id);
    return { ...syncResponses(state, { ...state, workouts }, by, new Date(now).toISOString()), pastChanges };
  }
  const entry = departure(state, old, group, by);
  entry.expires = change.expires;
  change.solo = !!entry.solo;
  const workouts = leaveWorkout(state.workouts, id, by);
  return { ...syncResponses(state, { ...state, workouts }, by, new Date(now).toISOString()), pastChanges,
    departures: [...state.departures ?? [], entry] };
}

export function undoPast(state: HistoryState, by: string, key: string, now = Date.now()): HistoryState {
  const change = state.pastChanges?.find(c => c.key === key && c.by === by && c.expires > now);
  if (!change || !formerGroups(state, by).some(g => g.id === change.group)) throw new Error("expired");
  const { id, group, type, previous, solo } = change;
  const old = state.workouts.find(w => w.id === id);
  if (old && (old.createdAt !== change.created ||
    !old.shares.some(s => s.group === group))) throw new Error("conflict");
  const pastChanges = state.pastChanges?.filter(c => c !== change);
  if (change.split) {
    const part = state.workouts.find(w => w.id === change.split);
    if (!old || old.people.includes(by) || old.type !== previous || !part || part.type !== type ||
      part.createdBy !== by || part.people.length !== 1 || part.people[0] !== by ||
      JSON.stringify(old.shares) !== JSON.stringify(part.shares)) throw new Error("conflict");
    const entry = { ...departure(state, part, group, by), id, solo: undefined, responses: undefined };
    const restored = restore({ ...state, workouts: state.workouts.filter(w => w !== part),
      departures: [...state.departures ?? [], entry] }, group, by, id);
    return { ...syncResponses(state, restored, by, new Date(now).toISOString()), pastChanges };
  }
  if (type !== null) {
    if (!old?.people.includes(by) || old.people.length !== 1 || old.type !== type) throw new Error("conflict");
    return { ...state, pastChanges, workouts: personalType(state.workouts, old, by, previous, id) };
  }
  if (old?.people.includes(by) || (old && solo)) throw new Error("conflict");
  const restored = restore(state, group, by, id);
  return { ...restored, pastChanges };
}
