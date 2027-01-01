import "server-only";
import { PEOPLE, type LegacyWorkout } from "./data";
import { standardTypes } from "./domain/group-types";
import type { State, Workout } from "./domain/types";
import { readDocument, updateDocument } from "./storage";

export const HOME_GROUP = "entrenos";

export function toWorkout({ person, ...fields }: LegacyWorkout): Workout {
  return {
    ...fields,
    people: [person],
    createdBy: person,
    photos: [],
    notes: [],
    shares: [{ group: HOME_GROUP, by: person }],
  };
}

async function legacyState(): Promise<State> {
  const legacy = await readDocument<LegacyWorkout[]>("entrenos.json", []);
  return {
    people: PEOPLE.map(({ id }) => ({
      id,
      email: null,
      photo: `/fotos/${id}.jpg`,
      joined: false,
      language: null,
      theme: null,
      messages: {},
    })),
    groups: [{
      id: HOME_GROUP,
      name: "Entrenos",
      adminEmail: null,
      people: PEOPLE.map(({ id, name }) => ({ id, name })),
      types: standardTypes,
    }],
    workouts: legacy.value.map(toWorkout),
  };
}

export async function readState(): Promise<State> {
  const { value } = await readDocument<State | null>("state.json", null);
  return value ?? legacyState();
}

export async function updateState(change: (state: State) => State): Promise<State> {
  return updateDocument("state.json", legacyState, change);
}
