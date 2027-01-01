import { expect, it, vi } from "vitest";
import { joinWorkout, RequestError } from "@/lib/client/workouts";
import { attachPhoto } from "./attachment";

vi.mock("@/lib/client/image", () => ({ shrink: async (file: Blob) => file }));
vi.mock("@/lib/client/workouts", async original => ({
  ...await original<typeof import("@/lib/client/workouts")>(),
  joinWorkout: vi.fn(),
}));

it("binds a photo to the selecting account and refuses an account switch", async () => {
  const selection = { file: new Blob(), owner: "ari" };
  await expect(attachPhoto("g", "post", selection, true, "bea")).rejects.toMatchObject({ code: "wrong_account" });
  expect(joinWorkout).not.toHaveBeenCalled();

  const conflict = new RequestError("wrong_account");
  vi.mocked(joinWorkout).mockRejectedValueOnce(conflict);
  await expect(attachPhoto("g", "post", selection, true, "ari")).rejects.toBe(conflict);
  expect(joinWorkout).toHaveBeenCalledWith("g", "post", expect.any(Blob), true, undefined, "ari");
});
