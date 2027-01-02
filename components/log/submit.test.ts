import { expect, test, vi } from "vitest";
import { joinWorkout, RequestError, saveWorkout } from "@/lib/client/workouts";
import { saveRecovery, submitDraft } from "./submit";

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
  expect(joinWorkout).toHaveBeenCalledWith("g", "other", draft.photo, true, "test", "me", undefined, draft.id);
});

test("stay on the page after a network failure and request login for an expired session", () => {
  expect(saveRecovery(new RequestError("network"))).toBe("retry");
  expect(saveRecovery(new TypeError("offline"))).toBe("retry");
  expect(saveRecovery(new RequestError("signed_out"))).toBe("login");
  expect(saveRecovery(new RequestError("already_attached"))).toBe("attached");
  expect(saveRecovery(new RequestError("wrong_account"))).toBe("error");
});

test.each(["network", "signed_out", "failed"])("retry after %s sends the same photo and workout ID", async code => {
  const draft = { id: "w", type: "gym", people: ["me"], once: true, photo: new Blob(["photo"]) };
  const save = vi.mocked(saveWorkout);
  save.mockRejectedValueOnce(new RequestError(code));
  await expect(submitDraft("g", "me", draft)).rejects.toMatchObject({ code });
  await submitDraft("g", "me", draft);
  expect(save.mock.lastCall?.[1]).toEqual({ ...draft, owner: "me" });
  expect(save.mock.lastCall?.[1].photo).toBe(draft.photo);
});
