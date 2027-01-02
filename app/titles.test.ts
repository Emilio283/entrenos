import { beforeEach, expect, it, vi } from "vitest";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { linkMetadata } from "@/lib/preview";
import { generateMetadata as entry } from "./page";
import { metadata as invitation } from "./g/[group]/page";
import { metadata as workout } from "./p/[post]/page";
import { generateMetadata as gallery } from "./g/[group]/galeria/page";
import { generateMetadata as activity } from "./g/[group]/hoy/page";
import { generateMetadata as settings } from "./g/[group]/ajustes/page";
import { generateMetadata as profile } from "./g/[group]/personas/[person]/page";
import { generateMetadata as management } from "./g/[group]/admin/page";
import { generateMetadata as history } from "./historial/page";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "accept-language": "en" }) }));

const params = Promise.resolve({ group: "g", person: "other" });
const admin = { params, searchParams: Promise.resolve({}) };
const people = { params, searchParams: Promise.resolve({ view: "people" }) };
let state: State;

beforeEach(() => {
  state = {
    people: ["me", "other"].map(id => ({
      id, email: id + "@example.test", name: id === "me" ? "Reader" : "Teammate",
      photo: null, joined: true, language: null, theme: null, messages: {},
    })),
    groups: [{ id: "g", name: "Club", admins: ["me"], types: [],
      people: [{ id: "me", name: "One" }, { id: "other", name: "Two" }] }],
    workouts: [],
  };
  vi.mocked(getSession).mockResolvedValue({ email: "me@example.test", state });
});

it.each([
  ["es", "Galería", "Actividad", "Ajustes", "Mis entrenos anteriores", "Personas y tipos"],
  ["en", "Gallery", "Activity", "Settings", "My past workouts", "People and types"],
] as const)("uses the reader’s %s titles and the correct group or app name", async (language, album, day, account, past, adminTitle) => {
  state.people[0].language = language;
  expect(await gallery({ params })).toEqual({ title: album + " · Club" });
  expect(await activity({ params })).toEqual({ title: day + " · Club" });
  expect(await profile({ params })).toEqual({ title: "Teammate · Club" });
  expect(await management(admin)).toEqual({ title: adminTitle + " · Club" });
  expect(await settings()).toEqual({ title: account + " · Entrenos" });
  expect(await history()).toEqual({ title: past + " · Entrenos" });
});

it.each(["signed out", "outsider", "left", "deleted"])("returns no private names when access is denied (%s)", async reason => {
  if (reason === "signed out") vi.mocked(getSession).mockResolvedValue(null);
  if (reason === "outsider") state.groups[0].people.shift();
  if (reason === "left") state.groups[0].people[0].left = true;
  if (reason === "deleted") state.groups[0].deleted = true;
  for (const route of [gallery, activity, profile, management]) {
    await expect(route(people)).rejects.toThrow("NEXT_REDIRECT");
  }
  expect(await settings()).toEqual({ title: "Settings · Entrenos" });
  expect(await history()).toEqual({ title: "My past workouts · Entrenos" });
});

it("withholds a former member’s name even from a current admin", async () => {
  state.groups[0].people[1].left = true;
  await expect(profile({ params })).rejects.toThrow("404");
});

it("allows a member to see the people view but guards the admin page", async () => {
  state.groups[0].admins = ["other"];
  await expect(management(admin)).rejects.toThrow("NEXT_REDIRECT");
  expect(await management(people)).toEqual({ title: "People and types · Club" });
});

it("keeps group and workout link previews anonymous even for a signed-in reader", async () => {
  expect(invitation).toEqual(linkMetadata("group"));
  expect(workout).toEqual({ title: "Entrenos", openGraph: { title: "Entrenos" } });
  for (const query of [{ group: "g" }, { grupo: "g" }, { invite: "token" }, { returnTo: "/p/post" }]) {
    expect(await entry({ params: Promise.resolve({}), searchParams: Promise.resolve(query) }))
      .toEqual(linkMetadata(query.returnTo ? "workout" : "group"));
  }
});
