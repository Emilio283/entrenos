import { expect, test } from "vitest";
import type { State } from "@/lib/domain/types";
import { groupsOf } from "@/lib/domain/visibility";
import { changePast, undoPast } from "./change";

function sample(partners: string[] = []): State {
  return {
    people: [{ id: "a", name: "Ana", email: "a@example.test", joined: true, language: null, theme: null, photo: null, messages: {} }],
    groups: [{ id: "g", name: "G", admins: [], types: [], people: [{ id: "a", name: "Ana", left: true }] }],
    workouts: [{ id: "w", people: ["a", ...partners], createdBy: "a", date: "2026-01-01", createdAt: "1",
      type: "gym", shares: [{ group: "g", by: "a" }], notes: [{ by: "a", text: "mine" }],
      photos: [{ id: "p", by: "a", once: true, seenBy: ["b"] }] }],
    responses: [{ group: "g", workout: "w", comments: [], reactions: [{ by: "b", kind: "heart", at: "1" }] }],
  };
}

test.each([false, true])("a history undo in time preserves photos, notes, responses and access (shared %s)", shared => {
  const state = sample(shared ? ["b"] : []);
  const now = Date.now();
  const next = changePast(state, "a", "g", "w", null, "key", now);
  expect(next.workouts[0]?.people ?? []).toEqual(shared ? ["b"] : []);
  expect(() => undoPast(next, "b", "key", now + 1)).toThrow();
  expect(() => undoPast(next, "a", "key", now + 30_000)).toThrow();
  const restored = undoPast(next, "a", "key", now + 29_000);
  expect(restored.workouts[0].photos).toEqual(state.workouts[0].photos);
  expect(restored.workouts[0].notes).toEqual(state.workouts[0].notes);
  expect(restored.responses?.[0].reactions).toEqual(state.responses?.[0].reactions);
  expect(groupsOf(restored, "a@example.test")).toEqual([]);
  expect(() => undoPast(restored, "a", "key", now + 29_000)).toThrow();
});

test("historical type undo can restore a retired type but cannot overwrite a later change", () => {
  const next = changePast(sample(), "a", "g", "w", "otro", "key", 100);
  expect(undoPast(next, "a", "key", 101).workouts[0].type).toBe("gym");
  next.workouts[0].type = "cardio";
  expect(() => undoPast(next, "a", "key", 102)).toThrow();
  expect(() => changePast(sample(), "b", "g", "w", null, "x", 0)).toThrow();
});

test("undo refuses rejoined members and unrelated replacement workouts", () => {
  const next = changePast(sample(["b"]), "a", "g", "w", null, "key");
  const changed = { ...next, workouts: next.workouts.map(w => ({ ...w, createdAt: "2" })) };
  expect(() => undoPast(changed, "a", "key")).toThrow("conflict");
  delete next.groups[0].people[0].left;
  expect(() => undoPast(next, "a", "key")).toThrow("expired");
});

test("changing a former participant's type and undoing it never changes a partner's type", () => {
  const state = sample(["b"]);
  state.workouts[0].createdBy = "b";
  const next = changePast(state, "a", "g", "w", "otro", "key");
  expect(next.workouts.find(w => w.people.includes("b"))?.type).toBe("gym");
  expect(next.workouts.find(w => w.people.includes("a"))?.type).toBe("otro");
  const restored = undoPast(next, "a", "key");
  expect(restored.workouts).toHaveLength(1);
  expect(restored.workouts[0].people.sort()).toEqual(["a", "b"]);
  expect(restored.workouts[0].photos).toEqual(state.workouts[0].photos);
});
