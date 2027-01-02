import { expect, it, vi } from "vitest";
import { currentAccount } from "@/lib/access";
import { mutate } from "@/app/api/groups/[group]/workouts/mutate";
import { POST } from "./route";

vi.mock("@/lib/access", () => ({ currentAccount: vi.fn(), withRouteAccount: (run: () => Promise<Response>) => run() }));
vi.mock("@/app/api/groups/[group]/workouts/mutate", () => ({
  mutate: vi.fn(async () => new Response(null, { status: 204 })),
}));

it("rejects a changed account before publishing, even with the same group", async () => {
  vi.mocked(currentAccount).mockResolvedValue({ person: { id: "b" } } as NonNullable<Awaited<ReturnType<typeof currentAccount>>>);
  expect((await attach()).status).toBe(403);
  expect(mutate).not.toHaveBeenCalled();
});

it("requires sign-in again and only retries for the original person", async () => {
  vi.mocked(currentAccount).mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ person: { id: "a" } } as NonNullable<Awaited<ReturnType<typeof currentAccount>>>);
  expect((await attach()).status).toBe(401);
  expect((await attach()).status).toBe(204);
  expect(mutate).toHaveBeenCalledTimes(1);
  expect(mutate).toHaveBeenCalledWith(expect.any(Request), "g", "join", "workout");
});

function attach() {
  return POST(new Request("https://example.test/g/g/hoy/attach?person=a&post=workout"), {
    params: Promise.resolve({ group: "g" }),
  });
}
