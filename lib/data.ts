import type { Workout } from "./domain/types";

export const PEOPLE = [
  { id: "dikran", name: "Dikran" },
  { id: "javo", name: "Javo" },
  { id: "nemo", name: "Nemo" },
  { id: "fede", name: "Fede" },
] as const;

export const TYPES = [
  "gym",
  "calistenia",
  "natacion",
  "kickboxing",
  "cardio",
  "escalada",
  "otro",
] as const;

export type LegacyWorkout = Pick<Workout, "id" | "date" | "type" | "createdAt"> & { person: string };

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
