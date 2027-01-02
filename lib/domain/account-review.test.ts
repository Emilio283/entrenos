import { expect, test } from "vitest";
import { changeMember } from "./groups";
import { respond, withdraw } from "./invitations";
import { inbox } from "./responses";
import type { State } from "./types";
import { membersOf } from "./visibility";

const admin = "a@example.test";
const address = "b@example.test";
const corrected = "new@example.test";

function sample(): State {
  return {
    people: ["a", "b"].map(id => ({ id, email: id + "@example.test", name: "Luna Paz", joined: true,
      language: null, theme: null, messages: {}, photo: null })),
    groups: [{ id: "g", name: "Team", admins: ["a"], types: [], people: [{ id: "a", name: "A" }] }],
    workouts: [],
  };
}

function invite(state: State, email: string) {
  return changeMember(state, state.groups[0], admin, { name: "B", email }, "new");
}

test("a former group blocks email correction only while it retains the member’s workouts", () => {
  const state = sample();
  state.groups[0].people.push({ id: "b", name: "B" });
  state.groups.push({ id: "old", name: "Old", types: [], admins: [],
    people: [{ id: "b", name: "B", left: true }, { id: "a", name: "A" }] });
  state.workouts.push({ id: "w", date: "2026-01-01", createdAt: "2026-01-01", createdBy: "a",
    people: ["a", "b"], type: "gym", notes: [], photos: [], shares: [{ group: "old", by: "a" }] });
  const correct = () => changeMember(state, state.groups[0], admin,
    { name: "B", originalEmail: address, email: corrected }, "unused", "b");
  const before = structuredClone(state);
  expect(correct).toThrow(expect.objectContaining({ message: "anotherGroup", status: 403 }));
  expect(state).toEqual(before);
  state.workouts[0].people = ["a"];
  expect(correct().people[1].email).toBe(corrected);
});

test.each([true, false])("editing an unaccepted invitation preserves a former account (deleted %s)", deleted => {
  const state = sample();
  state.groups.push({ id: "old", name: "Old", types: [], admins: [], deleted: deleted || undefined,
    people: [{ id: "b", name: "B", left: deleted ? undefined : true }] });
  const invited = invite(state, address);
  const next = withdraw(invited, invited.groups[0].invitations![0].id, admin, corrected);
  expect(next.people.find(p => p.email === address)).toEqual(state.people[1]);
  expect(next.people.find(p => p.email === corrected)?.id).toBe(next.groups[0].invitations![0].person);
  expect(membersOf(next, "g").map(m => m.id)).toEqual(["a"]);
  expect(next.groups[1]).toEqual(state.groups[1]);
});

test("a removed unused invitation frees the address for a history row", () => {
  const state = sample();
  Object.assign(state.people[1], { email: null, joined: false, name: undefined });
  state.groups[0].people.push({ id: "b", name: "B" });
  const pending = invite(state, address);
  expect(() => changeMember(pending, pending.groups[0], admin,
    { name: "B", originalEmail: null, email: address }, "unused", "b")).toThrow("duplicateEmail");
  const removed = withdraw(pending, pending.groups[0].invitations![0].id, admin);
  const next = changeMember(removed, removed.groups[0], admin,
    { name: "B", originalEmail: null, email: address }, "unused", "b");
  expect(next.people.filter(p => p.email === address).map(p => p.id)).toEqual(["b"]);
});

function joined(state: State) {
  const pending = invite(state, address);
  return respond(pending, pending.groups[0].invitations![0].id, address, "accept");
}

test("duplicate profile names have group-local numbers without changing stored names", () => {
  const state = sample();
  state.groups.push({ ...state.groups[0], id: "solo" });
  const next = joined(state);
  expect(membersOf(next, "g").map(m => m.name)).toEqual(["Luna Paz · 01", "Luna Paz · 02"]);
  expect(membersOf(next, "solo")[0].name).toBe("Luna Paz");
  expect(next.people[0].name).toBe("Luna Paz");
});

test("the bell keeps group numbers consistent after the first namesake leaves", () => {
  const state = joined(sample());
  state.groups[0].people[0].left = true;
  const [group] = inbox(state, address, "b", {}).groups;
  expect(group.members.map(m => m.name)).toEqual(["Luna Paz · 02"]);
  expect(group.history.map(m => m.name)).toEqual(["Luna Paz · 01", "Luna Paz · 02"]);
});

test("the bell counts corrections, sends the address only to its owner and expires the notice", () => {
  const state = joined(sample());
  state.people[1].correction = { id: "k", group: "g", by: "a", old: corrected, at: new Date().toISOString() };
  expect(inbox(state, address, "b").unread).toBe(1);
  expect(inbox(state, address, "b", {}).corrections[0].email).toBe(address);
  expect(inbox(state, admin, "a", {}).corrections[0].email).toBeUndefined();
  state.people[1].correction.at = "2000-01-01T00:00:00Z";
  expect(inbox(state, address, "b", {})).toMatchObject({ unread: 0, corrections: [] });
});
