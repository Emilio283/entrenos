import { expect, it, vi } from "vitest";
import type { State } from "@/lib/domain/types";
import ProfilePage from "./page";

const access = vi.hoisted(() => ({ requireMember: vi.fn() }));
vi.mock("@/lib/access", () => access);
vi.mock("@/lib/today", () => ({ today: async () => "2026-11-28" }));

const person = (id: string) => ({ id, email: id + "@example.test", photo: null, joined: true, language: null, theme: null, messages: {} });
const group = (id: string, people: string[]) => ({
  id, name: id, admins: [], types: [], people: people.map(p => ({ id: p, name: p })),
});

function stateWith(workoutGroup?: string): State {
  return {
    people: [person("viewer"), person("other")],
    groups: [group("gym", ["viewer", "other"]), group("climb", ["viewer", "other"]), group("secret", ["other"])],
    workouts: workoutGroup ? [{
      id: "w", people: ["other"], type: "gym", date: "2025-08-10", createdAt: "2025-08-10T12:00:00.000Z",
      createdBy: "other", photos: [], notes: [], shares: [{ group: workoutGroup, by: "other" }],
    }] : [],
  };
}

it.each([
  ["this group", "gym", true],
  ["another shared group", "climb", true],
  ["a group the viewer cannot see", "secret", false],
  ["no group", undefined, false],
] as const)("knows a person trained only from shared groups: %s", async (_, workoutGroup, trained) => {
  const state = stateWith(workoutGroup);
  access.requireMember.mockResolvedValue({ state, me: state.people[0], group: state.groups[0] });
  const page = await ProfilePage({ params: Promise.resolve({ group: "gym", person: "other" }) });
  expect(page.props.children.props.trained).toBe(trained);
});
