import { joinWorkout, RequestError, saveWorkout, type Draft } from "@/lib/client/workouts";

export function submitDraft(group: string, owner: string, { attempt, ...draft }: Draft,
  target = attempt?.target, expectedDate = attempt?.date) {
  return target
    ? joinWorkout(group, target, draft.photo, draft.once, draft.note, owner, expectedDate, draft.id)
    : saveWorkout(group, { ...draft, owner });
}

const refusals = new Set([
  "invalid", "invalid_note", "invalid_photo", "too_large", "forbidden", "left_group", "wrong_account",
  "unavailable", "type_removed", "same_day", "day_changed", "photo_changed", "private_note", "seen", "retry",
]);

export function saveRecovery(error: unknown) {
  if (!(error instanceof RequestError)) return "retry";
  if (error.code === "signed_out") return "login";
  if (error.code === "already_attached") return "attached";
  return refusals.has(error.code) ? "error" : "retry";
}
