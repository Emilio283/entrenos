import { renderToReadableStream } from "react-dom/server";
import { currentAccount } from "@/lib/access";
import { preferences } from "@/lib/preferences";
import type { State } from "@/lib/domain/types";
import { expect, it, vi } from "vitest";
import { canLeave } from "./linked-post";
import Page, { metadata } from "./page";

it("uses only the app name for public previews", () => {
  expect(metadata).toEqual({ title: "Entrenos", openGraph: { title: "Entrenos" } });
});

it("keeps undo available only for tagged participants who can leave", () => {
  const post = { mine: false, people: ["me"] };
  expect(canLeave(post, "me")).toBe(true);
  expect(canLeave(post, "other")).toBe(false);
  expect(canLeave({ ...post, mine: true }, "me")).toBe(false);
});

vi.mock("@/lib/login", () => ({ localAccounts: () => [] }));
vi.mock("@/lib/access", () => ({ currentAccount: vi.fn() }));
vi.mock("@/lib/preferences", () => ({ preferences: vi.fn() }));

async function unavailable(post: string, language: "en" | "es", active = true) {
  const person = { id: "me", email: "me@example.invalid", joined: true, photo: null,
    messages: {}, language, theme: null };
  const state: State = {
    people: [person],
    groups: [
      { id: "mine", name: "Mine", admins: [], types: [], people: active ? [{ id: "me", name: "Me" }] : [] },
      { id: "other", name: "Other", admins: [], types: [], people: [
        { id: "author", name: "Author" }, { id: "me", name: "Me", left: true },
      ] },
    ],
    workouts: [{ id: "private", createdBy: "author", people: ["author"], type: "gym",
      createdAt: "", date: "2026-01-01", photos: [], notes: [], shares: [{ group: "other", by: "author" }] }],
  };
  vi.mocked(currentAccount).mockResolvedValue({ state, person, email: person.email });
  vi.mocked(preferences).mockResolvedValue({ language, theme: null, chosen: null });
  const stream = await renderToReadableStream(Page({ params: Promise.resolve({ post }) }));
  await stream.allReady;
  return new Response(stream).text();
}

it("renders identical group navigation for deleted, invented and inaccessible workouts", async () => {
  for (const language of ["es", "en"] as const) {
    const deleted = await unavailable("deleted", language);
    expect(await unavailable("invented", language)).toBe(deleted);
    expect(await unavailable("private", language)).toBe(deleted);
    expect(deleted).toContain(language === "es" ? "Este entreno no está en tus grupos." : "This workout isn&#x27;t in your groups.");
    expect(deleted).toContain('href="/?groups=1"');
  }
});

it("offers an account switch without revealing whether the workout exists", async () => {
  const html = await unavailable("private", "es", false);
  expect(html).toContain("No estás en este grupo");
  expect(html).toContain('href="/api/auth/google?returnTo=%2Fp%2Fprivate">Cambiar cuenta</a>');
  expect(html).not.toMatch(/Author|Other|gym/);
  expect(await unavailable("missing", "es", false)).toBe(html.replace("%2Fprivate", "%2Fmissing"));
});
