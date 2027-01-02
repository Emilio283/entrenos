import { joinWorkout, RequestError, saveWorkout, type Draft } from "@/lib/client/workouts";

export function submitDraft(group: string, owner: string, draft: Draft, target?: string, expectedDate?: string) {
  return target
    ? joinWorkout(group, target, draft.photo, draft.once, draft.note, owner, expectedDate, draft.id)
    : saveWorkout(group, { ...draft, owner });
}

export function saveRecovery(error: unknown) {
  const code = error instanceof RequestError ? error.code : "network";
  if (code === "network" || code === "failed") return "retry";
  if (code === "signed_out") return "login";
  if (code === "already_attached") return "attached";
  return "error";
}
