import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { homeAwaitingLink, requireAdmin } from "@/lib/access";
import { PEOPLE } from "@/lib/data";
import { replaceGroup } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { deleteGroup, undoGroup } from "@/app/g/[group]/admin/actions";
import { invitation } from "../me/confirm/invitation";
import { PATCH as link } from "./[group]/people/[id]/route";
import { POST as add } from "./[group]/people/route";
import { PATCH as rename } from "./[group]/route";
import { GET, POST } from "./route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), updateState: vi.fn() }));

const stranger = "stranger@example.test";
const original = PEOPLE[0].id;
const request = (body = {}) => new Request("https://example.test", { method: "POST", body: JSON.stringify(body) });
const home = { params: Promise.resolve({ group: "entrenos", id: original }) };
let state: State;

beforeEach(() => {
  vi.stubEnv("GROUP_CREATORS", "founder@example.test");
  state = {
    people: [{ id: original, email: null, photo: null, joined: false, messages: {}, theme: null, language: null }],
    groups: [{ id: "entrenos", name: "Equipo", admins: [], people: [{ id: original, name: "One" }], types: [] }],
    workouts: [{ id: "old", date: "2026-01-01", createdAt: "2026-01-01", createdBy: original, people: [original],
      type: "gym", photos: [], notes: [], shares: [{ group: "entrenos", by: original }] }],
  };
  vi.mocked(getSession).mockImplementation(async () => ({ email: stranger, state }));
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

test("a stranger can create a group and administers only that one", async () => {
  const untouched = state.groups[0];
  const response = await POST(request({ name: "Mine" }));
  expect(response.status).toBe(200);
  const { id } = await response.json();
  expect((await requireAdmin(id, "route")).email).toBe(stranger);
  expect(await (await GET()).json()).toMatchObject({ groups: [{ id, name: "Mine" }] });
  expect(state.groups[1]).toBe(untouched);
});

test.each(["before", "after"])("a stranger cannot administer or claim the home group %s creating one", async when => {
  if (when === "after") await POST(request({ name: "Mine" }));
  const before = state;
  await expect(requireAdmin("entrenos", "route")).rejects.toMatchObject({ status: 403 });
  for (const response of [
    await add(request({ emails: stranger }), home),
    await add(request({ name: "Me", email: stranger }), home),
    await link(request({ name: "One", originalEmail: null, email: stranger }), home),
    await rename(request({ name: "Taken", originalName: "Equipo" }), home),
  ]) expect(response.status).toBe(403);
  expect(await deleteGroup("entrenos", "Equipo")).toBe("forbidden");
  expect(state).toBe(before);
  expect(state.groups.find(g => g.id === "entrenos")!.admins).toEqual([]);
});

test("new groups lead the list, keep earlier groups in place and receive their own invitations only once", async () => {
  const create = async (name: string, emails = "") => (await POST(request({ name, emails }))).json();
  const first = await create("First");
  const second = await create("Second");
  const previous = [...state.groups];
  const newest = await create("New", "guest@example.test");
  expect(state.groups.slice(1)).toEqual(previous);
  expect(state.groups[0]).toMatchObject({ id: newest.id, invitations: [{ email: "guest@example.test" }] });
  const saved = state;
  expect(await create("New", "guest@example.test")).toEqual({ error: "duplicateName" });
  expect(state).toBe(saved);
  const order = [{ id: newest.id }, { id: second.id }, { id: first.id }];
  expect(await (await GET()).json()).toMatchObject({ groups: order });
  expect(invitation(state, stranger, "/")?.id).toBe(newest.id);
  expect(invitation(state, stranger, "/?group=" + first.id)?.id).toBe(first.id);
  const removed = await deleteGroup(second.id, "Second");
  if (typeof removed === "string") throw new Error(removed);
  expect(await undoGroup(removed.undo)).toBe(second.id);
  expect(await (await GET()).json()).toMatchObject({ groups: order });
});

test("only a founder is told to link first", () => {
  expect(homeAwaitingLink(state, stranger)).toBeUndefined();
  expect(homeAwaitingLink(state, "founder@example.test")?.id).toBe("entrenos");
});

test("five groups per person, deleted ones included, whoever else administers them", async () => {
  for (let i = 1; i <= 5; i++) expect((await POST(request({ name: "Group " + i }))).status).toBe(200);
  const created = state.groups[0];
  state = replaceGroup(state, { ...created, deleted: true });
  const before = state;
  const response = await POST(request({ name: "Group 6" }));
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "groupLimit" });
  expect(state).toBe(before);
  vi.mocked(getSession).mockImplementation(async () => ({ email: "other@example.test", state }));
  expect((await POST(request({ name: "Group 1" }))).status).toBe(200);
});

test("signed out, nobody creates", async () => {
  vi.mocked(getSession).mockResolvedValue(null);
  expect((await POST(request({ name: "X" }))).status).toBe(401);
});
