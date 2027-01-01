import type { Photo, State, Workout } from "@/lib/domain/types";
import { joinWorkout, logWorkout, setNote } from "@/lib/domain/workouts";
import { fail } from "./input";

type Departure = Pick<Workout, "id" | "createdAt" | "notes" | "photos"> & {
  group: string;
  by: string;
  expires: number;
  solo?: Pick<Workout, "type" | "date" | "shares" | "createdBy">;
};

export type PrivateState = State & { departures?: Departure[] };

export function departure(workout: Workout, group: string, by: string): Departure {
  const { id, createdAt, type, date, shares, createdBy } = workout;
  return {
    id, createdAt, group, by, expires: Date.now() + 180_000,
    notes: workout.notes.filter(n => n.by === by),
    photos: workout.photos.filter(p => p.by === by),
    solo: workout.people.length === 1 ? { type, date, shares, createdBy } : undefined,
  };
}

export function restore(state: PrivateState, group: string, by: string, id: string) {
  const departures = state.departures ?? [];
  const entry = departures.findLast(d => d.group === group && d.by === by &&
    d.id === id && d.expires > Date.now());
  if (!entry) fail("expired", 403);
  const { photos, notes, createdAt, solo } = entry;
  const old = state.workouts.find(w => w.id === id);
  let workouts;
  if (old) {
    if (old.createdAt !== createdAt || !old.shares.some(s => s.group === group)) fail("expired", 403);
    if (old.photos.some(p => p.by === by) || old.notes.some(n => n.by === by)) fail("already_attached", 409);
    workouts = joinWorkout(state.workouts, id, [by], photos[0]);
    if (notes.length) workouts = setNote(workouts, id, by, notes[0].text);
  } else {
    if (!solo) fail("expired", 403);
    workouts = logWorkout(state.workouts, { ...solo, id, createdAt, people: [by], photos, notes });
  }
  return { ...state, workouts, departures: departures.filter(d => d !== entry) };
}

export function prune(state: PrivateState, removed: Photo[]): PrivateState {
  const departures = state.departures?.filter(d => {
    if (d.expires > Date.now()) return true;
    removed.push(...d.photos);
    return false;
  });
  return departures?.length === state.departures?.length ? state : { ...state, departures };
}
