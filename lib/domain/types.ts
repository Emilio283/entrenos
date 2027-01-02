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
  correction?: { id: string; group: string; by: string; old: string; at: string;
    invitations?: { group: string; invite: Invitation }[] };
  invites?: { day: string; count: number };
  bellReadAt?: string;
  bellDeferred?: Record<string, string>;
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
  lastSave?: string;
  id: string;
  name: string | null;
  photo: string | null;
  shown: boolean;
};

export type Invitation = {
  id: string;
  person: string;
  email: string;
  name: string;
  by?: string;
  at: string;
  deferred?: boolean;
  claims?: string;
};

export type Group = {
  nameSave?: string;
  id: string;
  name: string;
  deleted?: true;
  creator?: string;
  photo?: string;
  invitations?: Invitation[];
  entries?: { id: string; person: string; inviter?: string; by?: string; at: string }[];
  admins: string[];
  people: { id: string; joinedAt?: string; accepted?: string; name: string; left?: true; leftAt?: string }[];
  types: GroupType[];
};

export type Member = {
  left?: true;
  leftAt?: string;
  id: string;
  name: string;
  photo: string | null;
  joined: boolean;
};

export type Photo = {
  replacement?: string;
  joinRequest?: string;
  id: string;
  by: string;
  once: boolean;
  seenBy: string[];
  exhaustedIn?: string[];
};

export type Note = {
  by: string;
  text: string;
};

export type Share = {
  sharedAt?: string;
  history?: { people: string[]; photos: string[]; notes: string[] };
  frozen?: { by: string; leftAt?: string; present: boolean; photos: string[]; note: boolean }[];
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

export type Departure = Pick<Workout, "id" | "createdAt" | "notes" | "photos"> & {
  group: string;
  by: string;
  expires: number;
  responses?: Thread[];
  solo?: Pick<Workout, "type" | "date" | "shares" | "createdBy">;
};

export type State = {
  departures?: Departure[];
  responses?: Thread[];
  people: Person[];
  groups: Group[];
  workouts: Workout[];
};
