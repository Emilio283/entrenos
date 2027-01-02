import { expect, test } from "vitest";
import type { State } from "@/lib/domain/types";
import { invitation } from "./invitation";

const email = "ana@example.test";
const state: State = {
  people: [{ id: "a", email, photo: null, joined: false, theme: null, language: null, messages: {} }],
  groups: ["first", "second"].map(id => ({
    id, name: id, people: [{ id: "a", name: "Ana" }], types: [], admins: [],
  })),
  workouts: ["first", "first", "second"].map((group, index) => ({
    id: String(index), type: "gym", createdAt: "", date: "", createdBy: "a", people: ["a"],
    shares: [{ group, by: "a" }], photos: [], notes: [],
  })),
};

test.each(["/?group=second", "/?grupo=second", "/g/second/hoy", "/?returnTo=%2F%3Fgroup%3Dsecond"])(
  "the invitation selects only the linked membership and its history for %s", path => {
    expect(invitation(state, email, path)).toEqual({ id: "second", name: "second", count: 1 });
  });

test("a mismatched invitation never falls back to a different membership", () => {
  expect(invitation(state, email, "/?group=missing")).toBeUndefined();
  expect(invitation(state, email, "/g/unknown")).toBeUndefined();
  expect(invitation(state, email, "/")?.count).toBe(2);
});

test("without a link it names the group with the person's workouts, in any order", () => {
  expect(invitation({ ...state, groups: state.groups.toReversed() }, email, "/")).toEqual({ id: "first", name: "first", count: 2 });
});
