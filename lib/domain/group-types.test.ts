import { expect, test } from "vitest";
import { canLog, standardTypes, typeName, typePicture, typesIn } from "./group-types";
import type { Group, State, Workout } from "./types";

const sailing = { id: "t1", name: "Sailing", photo: "p1", shown: true };
const group = (id: string, types: Group["types"]): Group => ({
  id, name: id, admins: [], people: [{ id: "a", name: "Ana" }], types,
});
const home = group("home", standardTypes);
const boat = group("boat", [sailing, { ...standardTypes[0], shown: false }]);
const shared: Workout = {
  id: "w", people: ["a"], type: "t1", date: "2026-01-01", createdAt: "", createdBy: "a",
  photos: [], notes: [], shares: [{ group: "boat", by: "a" }, { group: "home", by: "a" }],
};
const state: State = { people: [], groups: [home, boat], workouts: [shared] };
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
  const empty = { ...home, people: [] };
  expect(typesIn({ ...state, groups: [empty, boat] }, empty).every((type) => type.own)).toBe(true);
  expect(typesIn(state, boat).map((type) => type.id)).toEqual(["t1", "gym", "otro"]);
});

test("names and pictures fall back to the built-in ones", () => {
  const types = typesIn(state, home);
  expect(typeName("t1", types, names)).toBe("Sailing");
  expect(typeName("natacion", types, names)).toBe("Natación");
  expect(typeName("gone", types, names)).toBe("Otro");
  expect(typePicture("t1", types, home.id)).toBe("/api/groups/home?photo=p1");
  expect(typePicture("t1", boat.types, boat.id)).toBe("/api/groups/boat?photo=p1");
  expect(typePicture("gym", types, home.id)).toBe("/tipos/gym.jpg");
  expect(typePicture("gone", types, home.id)).toBe("/tipos/otro.jpg");
});

test("type photo URLs encode both the current group and the photo", () => {
  expect(typePicture("t1", [{ ...sailing, photo: "p&1" }], "a/b")).toBe("/api/groups/a%2Fb?photo=p%261");
});
