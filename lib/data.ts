import type { Workout, WorkoutType } from "./domain/types";

export const PEOPLE = [
  { id: "dikran", name: "Dikran" },
  { id: "javo", name: "Javo" },
  { id: "nemo", name: "Nemo" },
  { id: "fede", name: "Fede" },
] as const;

export const TYPES = [
  { id: "gym", name: "GYM" },
  { id: "calistenia", name: "Calistenia" },
  { id: "natacion", name: "Natación" },
  { id: "kickboxing", name: "Kickboxing" },
  { id: "cardio", name: "Cardio" },
  { id: "escalada", name: "Escalada" },
  { id: "otro", name: "Otro" },
] as const;

export type BoardWorkout = Pick<Workout, "id" | "people" | "date" | "type" | "createdAt">;
export type LegacyWorkout = Omit<BoardWorkout, "people"> & { person: string };

export const typeName = (id: WorkoutType) => TYPES.find((t) => t.id === id)!.name;

export const isType = (v: unknown): v is WorkoutType => TYPES.some((t) => t.id === v);

const DAY_MS = 24 * 60 * 60 * 1000;

export function isWorkoutDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return false;
  return v >= "2026-01-01" && d.getTime() <= Date.now() + DAY_MS;
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export const byRecent = (a: BoardWorkout, b: BoardWorkout) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
