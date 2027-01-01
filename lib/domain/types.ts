import type { TYPES } from "../data";

export type WorkoutType = (typeof TYPES)[number]["id"];

export type Language = "es" | "en";
export type Theme = "light" | "dark";

export type Person = {
  id: string;
  email: string | null;
  photo: string | null;
  joined: boolean;
  language: Language | null;
  theme: Theme | null;
};

export type Group = {
  id: string;
  name: string;
  adminEmail: string | null;
  whatsapp: boolean;
  language: Language;
  people: { id: string; name: string }[];
};

export type Member = {
  id: string;
  name: string;
  photo: string | null;
  joined: boolean;
};

export type Photo = {
  id: string;
  by: string;
  once: boolean;
  seenBy: string[];
};

export type Share = {
  group: string;
  by: string;
};

export type Workout = {
  id: string;
  people: string[];
  type: WorkoutType;
  date: string;
  createdAt: string;
  createdBy: string;
  photos: Photo[];
  shares: Share[];
};

export type State = {
  people: Person[];
  groups: Group[];
  workouts: Workout[];
};
