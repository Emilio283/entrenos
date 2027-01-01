import type { Workout } from "./domain/types";

export const PEOPLE = [
  { id: "dikran", name: "Dikran" },
  { id: "javo", name: "Javo" },
  { id: "nemo", name: "Nemo" },
  { id: "fede", name: "Fede" },
] as const;

export const photoPrefix = "/api/people/photos/";
export const isPortrait = (id: string) => PEOPLE.some(person => person.id === id);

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

export function selectedDay(value: string | null, today: string) {
  if (!value || value < "2026-01-01" || value > today || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : today;
}
