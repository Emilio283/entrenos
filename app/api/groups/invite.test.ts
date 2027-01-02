import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PEOPLE } from "@/lib/data";
import { INVITE_LIMIT } from "@/lib/domain/groups";
import { respond } from "@/lib/domain/invitations";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { Management } from "@/components/groups/management";
import { PATCH as link } from "./[group]/people/[id]/route";
import { POST as add } from "./[group]/people/route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), updateState: vi.fn() }));

const old = PEOPLE[0].id;
const person = (id: string, email: string | null, name?: string) =>
  ({ id, email, name, photo: null, joined: !!email, messages: {}, theme: null, language: null });
const request = (body: object) => new Request("https://example.test", { method: "POST", body: JSON.stringify(body) });
const at = (group: string, id = "") => ({ params: Promise.resolve({ group, id }) });
let state: State;

beforeEach(() => {
  vi.stubEnv("GROUP_CREATORS", "");
  state = {
    people: [person("boss", "boss@example.test", "Boss"), person(old, null), person("account", "old@example.test", "Luz")],
    groups: [
      { id: "entrenos", name: "Equipo", admins: ["boss"], people: [{ id: "boss", name: "Boss" }, { id: old, name: "One" }], types: [] },
      { id: "own", name: "Own", creator: "account", admins: ["account"], people: [{ id: "account", name: "Luz" }], types: [] },
    ],
    workouts: [{ id: "w", date: "2026-01-01", createdAt: "2026-01-01", createdBy: old, people: [old], type: "gym",
      photos: [], notes: [], shares: [{ group: "entrenos", by: old }] }],
  };
  vi.mocked(getSession).mockImplementation(async () => ({ email: "boss@example.test", state }));
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

const claim = () => link(request({ name: "One", originalEmail: null, email: "old@example.test" }), at("entrenos", old));

test("somebody who created a group first still gets their old name, once they accept", async () => {
  expect((await claim()).status).toBe(200);
  expect(state.people.find(p => p.id === old)!.email).toBeNull();
  const invitation = state.groups[0].invitations![0];
  expect(invitation).toMatchObject({ person: "account", claims: old });
  expect(() => respond(state, invitation.id, "boss@example.test", "accept")).toThrow("forbidden");

  const next = respond(state, invitation.id, "old@example.test", "accept");
  expect(next.people.map(p => p.id)).toEqual(["boss", old]);
  expect(next.people[1]).toMatchObject({ email: "old@example.test", name: "Luz" });
  expect(next.groups[1]).toMatchObject({ creator: old, admins: [old], people: [{ id: old }] });
  expect(next.groups[0].people.map(p => p.id)).toEqual(["boss", old]);
  expect(next.groups[0].admins).toEqual(["boss"]);
  expect(next.workouts).toEqual(state.workouts);
  expect(JSON.stringify(next)).not.toContain('"account"');
});

test("declining leaves both as they were", async () => {
  const before = state;
  await claim();
  const next = respond(state, state.groups[0].invitations![0].id, "old@example.test", "decline");
  expect(next.groups[0].people).toEqual(before.groups[0].people);
  expect(next.people.map(p => [p.id, p.email])).toEqual(before.people.map(p => [p.id, p.email]));
});

test("an old name that was linked meanwhile cannot be taken", async () => {
  await claim();
  const id = state.groups[0].invitations![0].id;
  state = { ...state, people: state.people.map(p => p.id === old ? { ...p, email: "new@example.test" } : p) };
  expect(() => respond(state, id, "old@example.test", "accept")).toThrow("forbidden");
});

test("an invitation looks the same whether the address has an account or not", async () => {
  const seen = [];
  for (const email of ["old@example.test", "nobody@example.test"]) {
    const response = await add(request({ emails: email }), at("entrenos"));
    const body = await response.json();
    const page = await Management({ id: "entrenos" });
    const row = page.props.people.find((p: { email: string }) => p.email === email);
    expect(body.share).toBe(row.invitation);
    seen.push({ status: response.status, keys: Object.keys(body).sort(), named: row.name === email.split("@")[0],
      row: { ...row, id: "", invitation: "", email: "", name: "" } });
  }
  expect(seen[0]).toEqual(seen[1]);
});

test("a daily cap on invitations that withdrawing does not reset", async () => {
  const list = (from: number, count: number) => Array.from({ length: count }, (_, i) => `p${from + i}@example.test`).join(" ");
  const before = state;
  const over = await add(request({ emails: list(0, INVITE_LIMIT + 1) }), at("entrenos"));
  expect([over.status, await over.json()]).toEqual([429, { error: "inviteLimit" }]);
  expect(state).toBe(before);
  expect((await add(request({ emails: list(0, INVITE_LIMIT) }), at("entrenos"))).status).toBe(200);
  state = { ...state, groups: state.groups.map(g => ({ ...g, invitations: [] })) };
  expect((await add(request({ emails: list(50, 1) }), at("entrenos"))).status).toBe(429);
  state = { ...state, people: state.people.map(p => p.invites ? { ...p, invites: { ...p.invites, day: "2000-01-01" } } : p) };
  expect((await add(request({ emails: list(50, 1) }), at("entrenos"))).status).toBe(200);
});

test.each([["created openly", "account"], ["from before", undefined]])("changing a member's address in a group %s", async (_, creator) => {
  state.people.push(person("member", "member@example.test", "Mora"), person("taken", "taken@example.test", "Teo"));
  state.groups[1] = { ...state.groups[1], creator, people: [...state.groups[1].people, { id: "member", name: "Mora", accepted: "i" }] };
  vi.mocked(getSession).mockImplementation(async () => ({ email: "old@example.test", state }));
  const before = state;
  const page = await Management({ id: "own" });
  expect(page.props.people.find((p: { id: string }) => p.id === "member").fixed).toBe(!!creator);
  const answers = [];
  for (const email of ["taken@example.test", "free@example.test"]) {
    const response = await link(request({ name: "Mora", originalEmail: "member@example.test", email }), at("own", "member"));
    answers.push([response.status, (await response.json()).error]);
  }
  expect(answers).toEqual(creator ? [[403, "forbidden"], [403, "forbidden"]] : [[400, "duplicateEmail"], [200, undefined]]);
  if (creator) expect(state).toBe(before);
});
