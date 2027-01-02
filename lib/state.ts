import "server-only";
import { cache } from "react";
import { PEOPLE, isPortrait, photoPrefix, type LegacyWorkout } from "./data";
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
      photo: photoPrefix + id,
      joined: false,
      language: null,
      theme: null,
      messages: {},
    })),
    groups: [{
      id: HOME_GROUP,
      name: "Entrenos",
      admins: [],
      people: PEOPLE.map(({ id, name }) => ({ id, name })),
      types: standardTypes,
    }],
    workouts: legacy.value.map(toWorkout),
  };
}

function normalizePhotos(state: State) {
  for (const person of state.people) {
    if (person.photo === `/fotos/${person.id}.jpg` && isPortrait(person.id))
      person.photo = photoPrefix + person.id;
  }
  return state;
}

export async function readFreshState(): Promise<State> {
  const { value } = await readDocument<State | null>("state.json", null);
  return value ? normalizePhotos(value) : legacyState();
}

export const readState = cache(readFreshState);

export async function updateState(change: (state: State) => State): Promise<State> {
  return updateDocument("state.json", legacyState, state => change(normalizePhotos(state)));
}
