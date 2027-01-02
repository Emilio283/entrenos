import { expect, test } from "vitest";
import { assignEmail } from "@/lib/domain/people";
import { standardTypes } from "@/lib/domain/group-types";
import { changeMember, updateRole } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { remember, reverse } from "./changes";
import { editTypes } from "./types";

const ids = ["ana", "beto", "caro", "dani"];
const mail = (id: string) => id + "@example.test";
const start: State = {
  people: ids.map(id => ({ id, email: mail(id), name: id, joined: true, photo: null, language: null, theme: null, messages: {} })),
  workouts: [],
  groups: [{ id: "g", name: "Group", admins: ["ana", "caro"], people: ids.map(id => ({ id, name: id })), types: editTypes(standardTypes, { action: "move", id: "gym", index: 0 }) }],
};

function hide(state: State, id: string) {
  const [group] = state.groups;
  return { ...state, groups: [{ ...group, types: editTypes(group.types, { action: "hide", id }) }] };
}

function remove(state: State, id: string, by = "ana") {
  const next = ids.includes(id) ? updateRole(state, "g", mail(by), id, "remove") : hide(state, id);
  return remember(state, next, "g", mail(by), id);
}

function seen({ groups: [group] }: State) {
  return {
    types: group.types.filter(type => type.shown).map(type => type.id),
    people: group.people.filter(person => !person.left).map(person => person.id),
    admins: [...group.admins].sort(),
  };
}

function orders<T>(items: T[]): T[][] {
  return items.length < 2 ? [items] : items.flatMap(item => orders(items.filter(other => other !== item)).map(rest => [item, ...rest]));
}

test("three removals, undone in any order, give the same lists back", () => {
  const all = ["gym", "calistenia", "natacion", "beto", "caro"];
  const lists = all.flatMap((a, i) => all.slice(i + 1).flatMap((b, j) => all.slice(i + j + 2).map(c => [a, b, c])));
  for (const done of lists.flatMap(orders)) for (const undone of orders(done)) {
    const removed = done.reduce<State>((state, id) => remove(state, id), start);
    const back = undone.reduce<State>((state, id) => reverse(state, mail("ana"), id), removed);
    expect(seen(back), `removed ${done}, undid ${undone}`).toEqual(seen(start));
  }
});

test("only a current admin can undo, except for the own leaving", () => {
  const removed = remove(start, "beto");
  const demoted = { ...removed, groups: [{ ...removed.groups[0], admins: ["caro"] }] };
  expect(() => reverse(demoted, mail("ana"), "beto")).toThrow("forbidden");
  expect(() => reverse(remove(removed, "ana", "caro"), mail("ana"), "beto")).toThrow("forbidden");
  const left = remember(start, updateRole(start, "g", mail("dani"), "dani", "leave"), "g", mail("dani"), "left");
  expect(seen(reverse(left, mail("dani"), "left"))).toEqual(seen(start));
});

test("the creator can undo in a group that has no admins yet", () => {
  const empty = { ...start, groups: [{ ...start.groups[0], admins: [] }] };
  const hidden = remember(empty, hide(empty, "gym"), "g", "creator@example.test", "gym");
  expect(() => reverse(hidden, "creator@example.test", "gym")).toThrow("forbidden");
  expect(seen(reverse(hidden, "creator@example.test", "gym", true))).toEqual(seen(empty));
});

test("a deleted group comes back only for its admin", () => {
  const deleted = remember(start, { ...start, groups: [{ ...start.groups[0], deleted: true }] }, "g", mail("ana"), "deleted");
  expect(reverse(deleted, mail("ana"), "deleted").groups).toEqual(start.groups);
  const demoted = { ...deleted, groups: [{ ...deleted.groups[0], admins: ["caro"] }] };
  expect(() => reverse(demoted, mail("ana"), "deleted")).toThrow("forbidden");
});

test.each([["caro", "isAdmin"], ["beto", "anotherGroup"]])("an undoable removal keeps %s's email protected", (id, reason) => {
  const other = { ...start.groups[0], id: "h", admins: ["dani"] };
  const initial = { ...start, groups: [...start.groups, other] };
  const removed = remove(initial, id);
  const correct = (state: State) => changeMember(state, other, mail("dani"),
    { name: id, originalEmail: mail(id), email: mail("new") }, "unused", id);
  expect(() => correct(removed)).toThrow(reason);
  expect(reverse(removed, mail("ana"), id).groups).toEqual(initial.groups);
  const expired = { ...removed, groupChanges: removed.groupChanges?.map(c => ({ ...c, expires: 0 })) };
  expect(correct(expired).people.find(p => p.id === id)?.email).toBe(mail("new"));
});

test.each(["demote", "remove"] as const)("undo cannot restore access after a verified address change following %s", action => {
  const next = updateRole(start, "g", mail("ana"), "caro", action);
  const saved = remember(start, next, "g", mail("ana"), "role");
  const changed = assignEmail(saved, "caro", mail("new"), "verified");
  expect(changed.groups).toEqual(saved.groups);
  expect(() => reverse(changed, mail("ana"), "role")).toThrow("conflict");
  const unrelated = assignEmail(saved, "beto", mail("new"), "verified");
  expect(seen(reverse(unrelated, mail("ana"), "role"))).toEqual(seen(start));
});
