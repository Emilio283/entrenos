import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/groups/[group]/workouts/route";
import { DELETE, PATCH } from "@/app/api/groups/[group]/workouts/[id]/route";
import type { State } from "./domain/types";
import { requireAdmin, requireMember, markJoined } from "./access";
import { getSession } from "./session";
import { readState, updateState } from "./state";

vi.mock("./session", () => ({ getSession: vi.fn() }));
vi.mock("./state", () => ({
  HOME_GROUP: "entrenos",
  readState: vi.fn(),
  updateState: vi.fn(),
}));
const email = "a@example.test";
const group = "entrenos";
const original: State = {
  people: [{ id: "a", joined: false, photo: null, email, language: null, theme: null, messages: {} }],
  groups: [{
    id: group,
    name: "Home",
    admins: [],
    people: [{ id: "a", name: "Ana" }],
    types: [],
  }],
  workouts: [{
    id: "one", type: "gym", date: "2026-01-01", createdAt: "2026-01-01T00:00:00Z",
    createdBy: "a", people: ["a"], photos: [], notes: [], shares: [{ group, by: "a" }],
  }],
};
const removed = { ...original, groups: [{ ...original.groups[0], people: [] }] };
const context = { params: Promise.resolve({ group, id: "one" }) };
const request = new Request("https://example.test/api/groups/entrenos/workouts/one", { method: "DELETE" });

beforeEach(() => {
  vi.mocked(getSession).mockImplementation(async () => ({ email, state: await readState() }));
  vi.mocked(readState).mockResolvedValue(original);
  vi.stubEnv("GROUP_CREATORS", "");
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

test.each([401, 403])("group workout handlers refuse access with %i", async (status) => {
  if (status === 401) vi.mocked(getSession).mockResolvedValue(null);
  else vi.mocked(readState).mockResolvedValue(removed);
  for (const response of await Promise.all([
    POST(request, context), PATCH(request, context), DELETE(request, context),
  ])) expect(response.status).toBe(status);
  expect(updateState).not.toHaveBeenCalled();
});

test("checks membership again against the state being written", async () => {
  vi.mocked(updateState).mockImplementation(async (change) => change(removed));
  expect((await DELETE(request, context)).status).toBe(403);
});

test("a member gets a safe profile and only a creator can bootstrap the original admin", async () => {
  expect((await requireMember(group)).me).toEqual({
    id: "a", name: "Ana", joined: false, photo: null,
  });
  await expect(requireAdmin(group)).rejects.toThrow();
  vi.stubEnv("GROUP_CREATORS", "A@example.test");
  expect((await requireAdmin(group)).email).toBe(email);
  vi.mocked(readState).mockResolvedValue({
    ...original, groups: [{ ...original.groups[0], admins: ["other"] }],
  });
  await expect(requireAdmin(group)).rejects.toThrow();
});

test("marks first entry once and leaves unknown accounts alone", () => {
  const joined = markJoined(original, email);
  expect(joined.people[0].joined).toBe(true);
  expect(markJoined(joined, email)).toBe(joined);
  expect(markJoined(original, "unknown@example.test")).toBe(original);
  expect(markJoined(removed, email)).toBe(removed);
});

test("a removed administrator cannot enter", async () => {
  vi.mocked(readState).mockResolvedValue({
    ...removed,
    groups: [{ ...removed.groups[0], admins: ["a"] }],
  });
  await expect(requireAdmin(group, "route")).rejects.toMatchObject({ status: 403 });
});

test("every administrator can enter", async () => {
  vi.mocked(readState).mockResolvedValue({
    ...original,
    groups: [{ ...original.groups[0], admins: ["other", "a"] }],
  });
  expect((await requireAdmin(group, "route")).email).toBe(email);
});

test("only a former member learns they left, including removal during a write", async () => {
  const { POST: comment } = await import("@/app/api/groups/[group]/workouts/[id]/comments/route");
  const { PUT: heart } = await import("@/app/api/groups/[group]/workouts/[id]/reaction/route");
  const left = structuredClone(original);
  left.groups[0].people[0].left = true;
  const deleted = structuredClone(original);
  deleted.groups[0].deleted = true;
  for (const send of [comment, heart]) {
    for (const [state, error] of [[left, "left_group"], [deleted, "left_group"], [removed, "forbidden"], [{ ...original, groups: [] }, "forbidden"]] as [State, string][]) {
      vi.mocked(readState).mockResolvedValue(state);
      const result = await send(request, context);
      expect(result.status).toBe(403);
      expect(await result.json()).toEqual({ error });
    }
    vi.mocked(readState).mockResolvedValue(original);
    vi.mocked(updateState).mockImplementation(async change => change(left));
    const result = await send(new Request(request.url, { method: "POST", body: "{}" }), context);
    expect(await result.json()).toEqual({ error: "left_group" });
  }
});

test("deleted workouts give the same refusal for comment, heart, leave and edit", async () => {
  const { POST: comment } = await import("@/app/api/groups/[group]/workouts/[id]/comments/route");
  const { PUT: heart } = await import("@/app/api/groups/[group]/workouts/[id]/reaction/route");
  const { POST: leave } = await import("@/app/api/groups/[group]/workouts/[id]/route");
  vi.mocked(updateState).mockImplementation(async change => change({ ...original, workouts: [] }));
  for (const send of [comment, heart, leave, PATCH]) {
    const form = new FormData();
    form.set("data", "{}");
    const result = await send(new Request(request.url + "?leave", {
      method: "POST", body: send === PATCH ? form : "{}",
    }), context);
    expect(result.status).toBe(404);
    expect(await result.json()).toEqual({ error: "unavailable" });
  }
});
