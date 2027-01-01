import { departure, restore, type PrivateState } from "@/app/api/groups/[group]/workouts/undo";
import { canLog } from "@/lib/domain/group-types";
import { syncResponses, type Thread } from "@/lib/domain/responses";
import { editWorkout, leaveWorkout } from "@/lib/domain/workouts";
import { formerGroups } from "./history";

type Change = {
  key: string; by: string; group: string; id: string; created: string; expires: number;
  previous: string; type: string | null; threads?: Thread[];
};
type HistoryState = PrivateState & { pastChanges?: Change[] };

export function changePast(state: HistoryState, by: string, group: string, id: string,
  type: string | null, key: string, now = Date.now()): HistoryState {
  const origin = formerGroups(state, by).find(g => g.id === group);
  const old = state.workouts.find(w => w.id === id);
  if (!origin || !old || old.createdBy !== by || !old.people.includes(by) ||
    !old.shares.some(s => s.group === group) || (type !== null && !canLog(origin, type))) throw new Error("forbidden");
  const change: Change = { key, by, group, id, created: old.createdAt, expires: now + 6000, previous: old.type, type };
  const pastChanges = [...(state.pastChanges ?? []).filter(c => c.expires > now && c.id !== id), change];
  if (type !== null) return { ...state, pastChanges, workouts: editWorkout(state.workouts, id, by, { type }) };
  const entry = departure(old, group, by);
  entry.expires = change.expires;
  if (entry.solo) change.threads = state.responses?.filter(r => r.workout === id);
  const workouts = leaveWorkout(state.workouts, id, by);
  return { ...syncResponses(state, { ...state, workouts }, by, new Date(now).toISOString()), pastChanges,
    departures: [...state.departures ?? [], entry] };
}

export function undoPast(state: HistoryState, by: string, key: string, now = Date.now()): HistoryState {
  const change = state.pastChanges?.find(c => c.key === key && c.by === by && c.expires > now);
  if (!change || !formerGroups(state, by).some(g => g.id === change.group)) throw new Error("expired");
  const { id, group, type, previous, threads } = change;
  const old = state.workouts.find(w => w.id === id);
  if (old && (old.createdAt !== change.created || old.createdBy !== by ||
    !old.shares.some(s => s.group === group))) throw new Error("conflict");
  const pastChanges = state.pastChanges?.filter(c => c !== change);
  if (type !== null) {
    if (!old?.people.includes(by) || old.type !== type) throw new Error("conflict");
    return { ...state, pastChanges, workouts: editWorkout(state.workouts, id, by, { type: previous }) };
  }
  if (old?.people.includes(by) || (old && threads)) throw new Error("conflict");
  const restored = restore(state, group, by, id);
  return { ...restored, pastChanges, responses: threads ? [...state.responses ?? [], ...threads] : state.responses };
}
