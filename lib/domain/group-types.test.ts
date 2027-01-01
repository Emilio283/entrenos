import { expect, test } from "vitest";
import { canLog, standardTypes, typeName, typePicture, typesIn } from "./group-types";
import type { Group, State, Workout } from "./types";

const sailing = { id: "t1", name: "Sailing", photo: "p1", shown: true };
const group = (id: string, types: Group["types"]): Group => ({
  id, name: id, adminEmail: null, people: [], types,
});
const home = group("home", standardTypes);
const boat = group("boat", [sailing, { ...standardTypes[0], shown: false }]);
const shared = { type: "t1", shares: [{ group: "boat", by: "a" }, { group: "home", by: "a" }] };
const state: State = { people: [], groups: [home, boat], workouts: [shared as Workout] };
const names = {
  gym: "GYM", calistenia: "Calistenia", natacion: "Natación", kickboxing: "Kickboxing",
  cardio: "Cardio", escalada: "Escalada", otro: "Otro",
};

test("a group logs its visible types and always Otro", () => {
  expect(canLog(boat, "t1")).toBe(true);
  expect(canLog(boat, "gym")).toBe(false);
  expect(canLog(boat, "otro")).toBe(true);
  expect(canLog(home, "t1")).toBe(false);
});

test("a shared workout brings its type along without joining the group's own list", () => {
  expect(typesIn(state, home).filter((type) => !type.own)).toEqual([{ ...sailing, own: false }]);
  expect(typesIn({ ...state, workouts: [] }, home).every((type) => type.own)).toBe(true);
});

test("names and pictures fall back to the built-in ones", () => {
  const types = typesIn(state, home);
  expect(typeName("t1", types, names)).toBe("Sailing");
  expect(typeName("natacion", types, names)).toBe("Natación");
  expect(typeName("gone", types, names)).toBe("Otro");
  expect(typePicture("t1", types)).toBe("/api/types/photos/p1");
  expect(typePicture("gym", types)).toBe("/tipos/gym.jpg");
  expect(typePicture("gone", types)).toBe("/tipos/otro.jpg");
});
