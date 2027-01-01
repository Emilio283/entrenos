import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/workouts/route";
import { DELETE, PATCH } from "@/app/api/workouts/[id]/route";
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
    adminEmail: null,
    people: [{ id: "a", name: "Ana" }],
    types: [],
  }],
  workouts: [],
};
const removed = { ...original, groups: [{ ...original.groups[0], people: [] }] };
const context = { params: Promise.resolve({ id: "one" }) };
const request = new Request("https://example.test/api/workouts/one", { method: "DELETE" });

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue({ email });
  vi.mocked(readState).mockResolvedValue(original);
  vi.stubEnv("GROUP_CREATORS", "");
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

test.each([401, 403])("all board handlers refuse access with %i", async (status) => {
  if (status === 401) vi.mocked(getSession).mockResolvedValue(null);
  else vi.mocked(readState).mockResolvedValue(removed);
  for (const response of await Promise.all([
    GET(), POST(request), PATCH(request, context), DELETE(request, context),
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
    ...original, groups: [{ ...original.groups[0], adminEmail: "other@example.test" }],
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

test("a removed administrator cannot rely on a stale admin address", async () => {
  vi.mocked(readState).mockResolvedValue({
    ...removed,
    groups: [{ ...removed.groups[0], adminEmail: email }],
  });
  await expect(requireAdmin(group, "route")).rejects.toMatchObject({ status: 403 });
});

test("a listed administrator can enter with a case-insensitive email match", async () => {
  vi.mocked(readState).mockResolvedValue({
    ...original,
    groups: [{ ...original.groups[0], adminEmail: email.toUpperCase() }],
  });
  expect((await requireAdmin(group, "route")).email).toBe(email);
});
