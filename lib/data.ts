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

export type PersonId = (typeof PEOPLE)[number]["id"];
export type TypeId = (typeof TYPES)[number]["id"];

export type Workout = {
  id: string;
  person: PersonId;
  type: TypeId;
  /** Day of the workout, YYYY-MM-DD */
  date: string;
  /** When it was logged, ISO 8601 */
  createdAt: string;
};

export const personName = (id: PersonId) => PEOPLE.find((p) => p.id === id)!.name;
export const typeName = (id: TypeId) => TYPES.find((t) => t.id === id)!.name;

export const isPerson = (v: unknown): v is PersonId => PEOPLE.some((p) => p.id === v);
export const isType = (v: unknown): v is TypeId => TYPES.some((t) => t.id === v);

const DAY_MS = 24 * 60 * 60 * 1000;

/** A real date, from 2026 on and not in the future (with a one-day margin for time zones). */
export function isWorkoutDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return false;
  return v >= "2026-01-01" && d.getTime() <= Date.now() + DAY_MS;
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Most recent first. */
export const byRecent = (a: Workout, b: Workout) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
