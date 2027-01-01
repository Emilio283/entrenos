import { expect, test } from "vitest";
import {
  countFor,
  joinWorkout,
  leaveWorkout,
  logWorkout,
  openOnce,
  ranking,
  sameDayMatch,
  shareWorkout,
  unshareWorkout,
} from "./workouts";
import { audienceOf, groupsOf, membersOf, workoutsIn } from "./visibility";
import { assignEmail } from "./people";
import type { Group, Person, State, Workout } from "./types";

const share = { group: "home", by: "a" };
const other = { group: "away", by: "b" };
const photo = { id: "pic", by: "a", once: true, seenBy: [] };
const workout: Workout = {
  id: "one",
  date: "2026-05-01",
  createdAt: "2026-05-01T12:00:00Z",
  type: "gym",
  createdBy: "a",
  people: ["a", "b"],
  photos: [photo],
  notes: [{ by: "a", text: "Salió" }],
  shares: [share],
};
const people = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const profiles: Person[] = ["a", "b", "c", "d", "outsider"].map((id) => ({
  id,
  joined: id === "b",
  language: id === "b" ? "en" : null,
  theme: id === "b" ? "dark" : null,
  messages: {},
  photo: id === "b" ? "/api/people/photos/example" : null,
  email: id === "b" ? "bee@example.test" : null,
}));
const group: Group = {
  id: "home",
  name: "Home",
  people,
  admins: [],
  types: [],
};
const all = [workout];
const base = { people: profiles, groups: [group], workouts: all };

test("members get the group name and shared profile without an email", () => {
  const away = { ...group, id: "away", people: [{ id: "b", name: "Bea" }] };
  const state = { ...base, groups: [group, away] };
  const member = { id: "b", name: "Bea", joined: true, photo: "/api/people/photos/example" };
  expect(membersOf(state, "away")).toEqual([member]);
  expect(membersOf(state, "home")[1]).toEqual({ ...member, name: "B" });
  expect(membersOf(state, "unknown")).toEqual([]);
  expect(groupsOf(state, "BEE@example.test")).toEqual([group, away]);
});

test("assigning a new address edits only the central record", () => {
  const changed = assignEmail(base, "a", "NEW@example.test");
  expect(changed.people[0]).toEqual({ ...profiles[0], email: "new@example.test" });
  expect(changed.groups).toBe(base.groups);
  expect(changed.workouts).toBe(all);
});

test("an email already used by someone else never merges two accounts", () => {
  const state = assignEmail(assignEmail(base, "a", "a@example.test"), "c", "c@example.test");
  expect(() => assignEmail(state, "a", "C@example.test")).toThrow("Email belongs to someone else");
});

test("counts participants once and ranks ties by type", () => {
  const more = logWorkout(all, { ...workout, id: "two", type: "otro", people: ["a", "a"] });
  expect(logWorkout(more, workout)).toBe(more);
  expect(more[1].people).toEqual(["a"]);
  expect(countFor(more, "a")).toBe(2);
  expect(countFor(more, "a", "gym")).toBe(1);
  expect(ranking(membersOf(base, "home"), more, "gym").map((r) => r.place)).toEqual([1, 1, 3]);
  expect(sameDayMatch(all, "b", workout.date)).toBe(workout);
  expect(sameDayMatch(all, "c", workout.date)).toBeNull();
  expect(sameDayMatch(all, "a", "2026-05-02")).toBeNull();
});

test("joining, sharing and leaving preserve other participants", () => {
  const joined = joinWorkout(all, "one", ["b", "c", "c"], photo, other);
  expect(joined[0]).toMatchObject({ people: ["a", "b", "c"], photos: [photo], shares: [share, other] });
  expect(shareWorkout(joined, "one", { ...other, by: "a" })).toBe(joined);
  const left = leaveWorkout(joined, "one", "a");
  expect(left[0]).toMatchObject({ people: ["b", "c"], photos: [], notes: [], shares: [share, other] });
  expect(unshareWorkout(left, "one", "home")[0].shares).toEqual([other]);
  expect(leaveWorkout(leaveWorkout(left, "one", "b"), "one", "c")).toEqual([]);
});

test("removing the last share removes the workout", () => {
  expect(unshareWorkout(all, "one", "away")).toBe(all);
  expect(unshareWorkout(all, "one", "home")).toEqual([]);
});

const fourth = { ...people[0], id: "d", name: "D" };

test("a solo photo lasts until all three other group members open it", () => {
  const solo = { ...workout, people: ["a"] };
  const state = { ...base, groups: [{ ...group, people: [...people, fourth] }], workouts: [solo] };
  const audience = audienceOf(state, solo, photo);
  expect(openOnce([solo], "pic", "outsider", audience).allowed).toBe(false);
  expect(openOnce([solo], "missing", "b", audience).allowed).toBe(false);
  const first = openOnce([solo], "pic", "b", audience);
  expect(first).toMatchObject({ allowed: true, exhausted: false });
  expect(openOnce(first.workouts, "pic", "b", audience).allowed).toBe(false);
  const second = openOnce(first.workouts, "pic", "c", audience);
  expect(second).toMatchObject({ allowed: true, exhausted: false });
  expect(openOnce(second.workouts, "pic", "d", audience)).toMatchObject({
    allowed: true, exhausted: true,
  });
});

test("the audience is everyone in the shared groups where the author is visible", () => {
  const shared = shareWorkout(all, "one", other);
  const workouts = shareWorkout(shared, "one", { group: "without-author", by: "b" });
  const groups = [
    group,
    { ...group, id: "away", people: [people[0], fourth] },
    { ...group, id: "without-author", people: [{ ...fourth, id: "stranger" }] },
    { ...group, id: "unused", people: [{ ...fourth, id: "outsider" }] },
  ];
  const audience = audienceOf({ people: profiles, groups, workouts }, workouts[0], photo);
  expect(audience.sort()).toEqual(["a", "b", "c", "d"]);
  const first = openOnce(workouts, "pic", "b", audience);
  const second = openOnce(first.workouts, "pic", "c", audience);
  expect(second.exhausted).toBe(false);
  expect(openOnce(second.workouts, "pic", "d", audience).exhausted).toBe(true);
});

test("a group projection hides outsiders even in metadata", () => {
  const hidden = {
    ...workout,
    createdBy: "b",
    shares: [other, { ...share, by: "b" }],
    photos: [{ ...photo, seenBy: ["b"] }, { ...photo, by: "b", id: "secret" }],
  };
  const groups = [{ ...group, people: people.slice(0, 1) }];
  const state = { people: profiles, groups, workouts: [hidden] };
  expect(workoutsIn(state, "home")).toEqual([
    { ...workout, people: ["a"], createdBy: "", shares: [{ ...share, by: "" }] },
  ]);
  expect(workoutsIn(state, "away")).toEqual([]);
  const elsewhere = { ...workout, shares: [other] };
  expect(workoutsIn({ people: profiles, groups, workouts: [elsewhere] }, "home")).toEqual([]);
});

test("assigning an existing address unifies references and keeps each local name", () => {
  const second = {
    ...workout,
    id: "two",
    createdBy: "b",
    people: ["b"],
    shares: [other],
    photos: [{ ...photo, by: "b", seenBy: ["a", "b"] }],
  };
  const state: State = {
    people: profiles,
    groups: [
      { ...group, people: [people[0]] },
      { ...group, id: "away", people: [people[1]] },
    ],
    workouts: [workout, second],
  };
  const merged = assignEmail(state, "a", "BEE@example.test");
  expect(merged.people).toHaveLength(profiles.length - 1);
  expect(merged.people.some((person) => person.id === "b")).toBe(false);
  expect(merged.people[0]).toEqual({ ...profiles[1], id: "a" });
  expect(merged.groups[1].people).toEqual([{ id: "a", name: "B" }]);
  const memberships = groupsOf(merged, "Bee@example.test");
  expect(memberships.map((group) => group.people[0].name)).toEqual(["A", "B"]);
  expect(merged.workouts.map((workout) => workout.people)).toEqual([["a"], ["a"]]);
  expect(merged.workouts[1]).toMatchObject({
    createdBy: "a",
    shares: [{ ...other, by: "a" }],
    photos: [{ ...photo, seenBy: ["a"] }],
  });
});

test("identity merges preserve threads and map authors, replies, tags and the newest reaction", () => {
  const note = { by: "b", at: "1", id: "n", text: "hi", replyTo: "c" };
  const state: State = { ...base, responses: [{
    workout: "one", group: "home",
    reactions: [{ by: "b", at: "2", kind: "heart" }, { by: "a", at: "1", kind: "fire" }],
    comments: [note, { ...note, id: "r", by: "c", replyTo: "b" }],
    tags: [{ by: "c", at: "1", to: "b" }],
    deleted: [{ note, until: "3" }],
  }, { workout: "other", group: "away", comments: [], reactions: [] }] };
  const merged = assignEmail(state, "a", "bee@example.test");
  expect(merged.responses).toMatchObject([{
    reactions: [{ by: "a", kind: "heart" }],
    comments: [{ by: "a", text: "hi" }, { by: "c", replyTo: "a" }],
    tags: [{ by: "c", to: "a" }],
    deleted: [{ note: { by: "a" } }],
  }, { workout: "other" }]);
});
