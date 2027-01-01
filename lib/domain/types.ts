import type { Thread } from "./responses";
import type { TYPES } from "../data";

export type BuiltInType = (typeof TYPES)[number];
export type WorkoutType = string;

export type Language = "es" | "en";
export type Theme = "light" | "dark";

export type Person = {
  version?: string;
  name?: string;
  muted?: string[];
  correction?: { id: string; group: string; by: string; old: string; at: string };
  bellReadAt?: string;
  id: string;
  email: string | null;
  photo: string | null;
  joined: boolean;
  language: Language | null;
  theme: Theme | null;
  messages: Record<string, MessageStyle>;
};

export type MessageStyle = {
  line: string;
  photo: boolean;
  list: boolean;
};

export type GroupType = {
  id: string;
  name: string | null;
  photo: string | null;
  shown: boolean;
};

export type Group = {
  id: string;
  name: string;
  deleted?: true;
  admins: string[];
  people: { id: string; name: string; left?: true }[];
  types: GroupType[];
};

export type Member = {
  left?: true;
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

export type Note = {
  by: string;
  text: string;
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
  notes: Note[];
  shares: Share[];
};

export type State = {
  responses?: Thread[];
  people: Person[];
  groups: Group[];
  workouts: Workout[];
};
