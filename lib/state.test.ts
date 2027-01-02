import { PEOPLE } from "./data";
import { changeMember, savePreferences, undoEmail } from "./domain/groups";
import { assignEmail } from "./domain/people";
import { inbox } from "./domain/responses";
import type { State, Person } from "./domain/types";
import { groupsOf, membersOf, sharedGroups } from "./domain/visibility";
import { countFor } from "./domain/workouts";
import { existsSync, mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readState, updateState } from "./state";
import { deletePhoto, readPhoto, writePhoto } from "./storage";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "entrenos-"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", folder);
  vi.stubEnv("VERCEL_ENV", "development");
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true });
});

test("legacy data stays byte-identical through conversion and first write", async () => {
  const file = join(folder, "dev", "state.json");
  const legacy = join(folder, "dev", "entrenos.json");
  const old = ["1", "2", "3"].map((id) => ({
    id,
    person: "nemo",
    date: "2026-12-12",
    type: "gym",
    createdAt: "2026-12-12T12:00:00Z",
  }));
  const bytes = ` ${JSON.stringify(old)}\n`;
  mkdirSync(join(folder, "dev"));
  writeFileSync(legacy, bytes);
  const state = await readState();
  expect(state.workouts[0]).toMatchObject({
    people: ["nemo"],
    createdBy: "nemo",
    photos: [],
    notes: [],
    shares: [{ group: "entrenos", by: "nemo" }],
  });
  expect(state.groups[0].people).toHaveLength(4);
  expect(state.groups[0].types.map((type) => type.id)).toEqual([
    "gym", "calistenia", "natacion", "kickboxing", "cardio", "escalada", "otro",
  ]);
  expect(state.people).toHaveLength(4);
  for (const person of state.people) {
    expect(state.groups[0].people.find((member) => member.id === person.id))
      .toEqual({ id: person.id, name: expect.any(String) });
    expect(person).toMatchObject({ language: null, theme: null, messages: {} });
    expect(person.photo).toBe(`/api/people/photos/${person.id}`);
  }
  await updateState((state) => state);
  expect(existsSync(file)).toBe(false);
  await updateState((current) => ({
    ...current,
    workouts: [...current.workouts, { ...current.workouts[0], id: "new" }],
  }));
  const ids = (await readState()).workouts.map((workout) => workout.id);
  expect(ids).toEqual(["1", "2", "3", "new"]);
  expect(readFileSync(legacy, "utf8")).toBe(bytes);
});

test("concurrent changes survive even on first write", async () => {
  const changes = Array.from({ length: 20 }, (_, index) =>
    updateState((state) => ({
      ...state,
      groups: [...state.groups, { ...state.groups[0], id: String(index) }],
    })),
  );
  await Promise.all(changes);
  expect((await readState()).groups).toHaveLength(21);
});

test("stores and removes private photos locally", async () => {
  const path = "photos/example.jpg";
  await writePhoto(path, new Uint8Array([1, 2]).buffer);
  expect(await new Response(await readPhoto(path)).bytes()).toEqual(new Uint8Array([1, 2]));
  await deletePhoto(path);
  expect(await readPhoto(path)).toBeNull();
});

test("four legacy invitations preserve every workout and individual count", async () => {
  const old = PEOPLE.flatMap(({ id }, i) => Array.from({ length: i + 1 }, (_, j) => ({
    id: id + j, person: id, date: "2026-02-04", type: "gym", createdAt: "2026-02-04T10:00:00Z",
  })));
  mkdirSync(join(folder, "dev"));
  const file = join(folder, "dev", "entrenos.json");
  writeFileSync(file, JSON.stringify(old));
  const before = await readState();
  for (const { id, name } of PEOPLE) {
    await updateState(s => changeMember(s, s.groups[0], "owner@example.test",
      { name, originalEmail: null, email: id + "@example.test" }, "unused", id));
  }
  const after = await readState();
  expect(after.workouts).toEqual(before.workouts);
  expect(after.people.map(p => countFor(after.workouts, p.id))).toEqual([1, 2, 3, 4]);
  expect(after.people.map(p => p.email)).toEqual(PEOPLE.map(p => p.id + "@example.test"));
  expect(readFileSync(file, "utf8")).toBe(JSON.stringify(old));
});

test("two admins racing to correct one address cannot overwrite each other", async () => {
  const initial = await updateState(s => ({
    ...s, people: s.people.map(p => ({ ...p, email: p.id + "@example.test", joined: true })),
    groups: s.groups.map(g => ({ ...g, admins: g.people.slice(0, 2).map(p => p.id) })),
  }));
  const [a, b, target, other] = initial.people;
  const correct = (s: State, actor: Person, email: string) => changeMember(s, s.groups[0], actor.email!,
    { originalEmail: target.email, name: "Alex", email }, "unused", target.id);
  expect(() => correct(initial, a, other.email!)).toThrow("duplicateEmail");
  expect(() => correct(initial, other, "new@example.test")).toThrow("forbidden");
  expect(() => correct({ ...initial, groups: [...initial.groups, { ...initial.groups[0], id: "second" }] },
    a, "new@example.test")).toThrow("anotherGroup");
  const results = await Promise.allSettled([a,b].map(p =>
    updateState(s => correct(s, p, "new" + p.id + "@example.test"))));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  const state = await readState();
  const { correction, email } = state.people[2];
  const key = correction!.id;
  expect(groupsOf(state, target.email!)).toEqual([]);
  expect(inbox(state, email!, target.id).corrections).toMatchObject([{ id: key, mine: true }]);
  expect(inbox(state, b.email!, b.id).corrections).toHaveLength(1);
  expect(inbox(state, other.email!, other.id).corrections).toEqual([]);
  expect(undoEmail(state, a.email!, key).people[2].email).toBe(target.email);
  expect(() => undoEmail(assignEmail(state, other.id, target.email!), email!, key)).toThrow("duplicateEmail");
  correction!.at = "2000-01-01T00:00:00Z";
  expect(() => undoEmail(state, email!, key)).toThrow("forbidden");
});

test("confirmed names follow authors without exposing private groups or changing old names", async () => {
  const state = await readState();
  const [viewer, owner] = state.people;
  viewer.email = "v@example.test";
  owner.email = "o@example.test";
  const home = state.groups[0];
  state.groups.push({ ...home, id: "second", people: home.people.map(m => ({ ...m, name: "Alias" })) },
    { ...home, id: "secret", people: [home.people[1]] });
  expect(membersOf(state, "second")[1].name).toBe("Alias");
  const changed = savePreferences(state, owner.email, { name: "Alex", muted: true, group: "second", line: "Go!" });
  expect(sharedGroups(changed, viewer.email, owner.id).map(g => g.id)).toEqual(["entrenos", "second"]);
  for (const group of changed.groups) {
    const member = membersOf(changed, group.id).find(m => m.id === owner.id);
    expect(member?.name).toBe("Alex");
    expect(member).not.toHaveProperty("email");
  }
  expect(changed.people[1].messages.second.line).toBe("Go!");
  expect(changed.groups[1].people[1].name).toBe("Alias");
});

test("old saved portraits are served privately on read and on the next write", async () => {
  const state = await readState();
  const first = state.people[0];
  first.photo = `/fotos/${first.id}.jpg`;
  state.people[1].photo = null;
  state.people[2].photo = "/api/people/photos/upload";
  mkdirSync(join(folder, "dev"));
  writeFileSync(join(folder, "dev", "state.json"), JSON.stringify(state));
  const expected = ["/api/people/photos/" + first.id, null, "/api/people/photos/upload"];
  expect((await readState()).people.slice(0, 3).map(p => p.photo)).toEqual(expected);
  await updateState(s => {
    expect(s.people.slice(0, 3).map(p => p.photo)).toEqual(expected);
    return { ...s };
  });
});
