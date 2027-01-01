import { expect, test, vi } from "vitest";
import { joinWorkout, RequestError, saveWorkout } from "@/lib/client/workouts";
import { submitDraft } from "./submit";

vi.mock("@/lib/client/workouts", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/client/workouts")>(),
  saveWorkout: vi.fn(),
  joinWorkout: vi.fn(),
}));

test("save and join use the draft owner's account and keep the draft on rejection", async () => {
  const draft = Object.freeze({
    id: "w", type: "gym", people: ["friend", "me"], once: true, photo: new Blob(), note: "test",
  });
  const error = new RequestError("wrong_account");
  vi.mocked(saveWorkout).mockRejectedValueOnce(error);
  vi.mocked(joinWorkout).mockRejectedValueOnce(error);
  await expect(submitDraft("g", "me", draft)).rejects.toBe(error);
  expect(saveWorkout).toHaveBeenCalledWith("g", { ...draft, owner: "me" });
  await expect(submitDraft("g", "me", draft, "other")).rejects.toBe(error);
  expect(joinWorkout).toHaveBeenCalledWith("g", "other", draft.photo, true, "test", "me");
});
