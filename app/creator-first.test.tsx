import { renderToReadableStream } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { PEOPLE } from "@/lib/data";
import type { State } from "@/lib/domain/types";
import { readState, updateState } from "@/lib/state";
import { POST } from "./api/groups/route";
import Page from "./page";

vi.mock("@/lib/session", () => ({
  getSession: async () => ({ state: await readState(), email: "creator@example.test" }),
  identity: async () => ({ email: "creator@example.test" }),
}));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), updateState: vi.fn() }));
vi.mock("@/lib/today", () => ({ today: async () => "2027-01-01" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}), redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => new Map(), headers: async () => new Headers({ "accept-language": "es" }) }));
afterEach(() => vi.unstubAllEnvs());

it.each([
  { scenario: "first creator", manage: true, create: false },
  { scenario: "second creator", manage: false, create: false },
  { scenario: "linked creator", manage: false, create: true },
  { scenario: "all originals linked", manage: true, create: true },
  { scenario: "unlinked original left", manage: true, create: true },
  { scenario: "empty installation", manage: true, create: true },
  { scenario: "deleted home", manage: false, create: true },
  { scenario: "non-creator", manage: false, create: false },
])("the page and POST for $scenario", async ({ scenario, manage, create }) => {
  const email = "creator@example.test";
  vi.stubEnv("GROUP_CREATORS", scenario === "non-creator" ? "" : email);
  const owner = PEOPLE[0].id;
  const other = PEOPLE[1].id;
  const linked = scenario === "linked creator";
  let state: State = {
    people: [owner, other, "extra"].map(id => ({
      id, name: id, joined: true, photo: null, language: null, theme: null, messages: {},
      email: id === owner ? (linked ? email : "owner@example.test") :
        id === other && scenario === "all originals linked" ? "other@example.test" : null,
    })),
    groups: [{ id: "entrenos", name: "Equipo", types: [],
      deleted: scenario === "deleted home" ? true : undefined,
      admins: scenario === "second creator" || linked ? [owner] : [],
      people: [{ id: owner, name: "One" }, { id: other, name: "Two", left: scenario === "unlinked original left" ? true : undefined },
        { id: "extra", name: "Extra" }],
    }],
    workouts: scenario === "empty installation" ? [] : [{
      id: "old", date: "2026-01-01", createdAt: "2026-01-01", createdBy: owner, people: [owner],
      type: "gym", photos: [], notes: [], shares: [{ group: "entrenos", by: owner }],
    }],
  };
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  const stream = await renderToReadableStream(<LanguageProvider language="es" theme={null}>
    <Page params={Promise.resolve({})} searchParams={Promise.resolve(linked ? { groups: "1" } : {})} />
  </LanguageProvider>);
  await stream.allReady;
  const html = await new Response(stream).text();
  expect(html.includes("/?manage=entrenos")).toBe(manage);
  expect(html.includes("Vincular mi nombre")).toBe(manage);
  expect(html.includes("Crear grupo")).toBe(create);
  expect(html.includes("Pedile a quien administra Equipo que agregue tu correo.")).toBe(scenario === "second creator");
  const before = state;
  const response = await POST(new Request("https://example.test/api/groups", {
    method: "POST", body: JSON.stringify({ name: "New" }),
  }));
  const allowed = create || scenario === "non-creator";
  expect(response.status).toBe(allowed ? 200 : 403);
  if (!allowed) expect(state).toBe(before);
  if (linked) expect(state.groups.at(-1)?.admins).toEqual([owner]);
});
