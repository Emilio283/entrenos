import { expect, it, vi } from "vitest";
import { focusParticipant } from "./picker";

it("focuses Cancel first and then restores the participant after cancel or removal", () => {
  const cancel = { focus: vi.fn() };
  const participant = { focus: vi.fn() };
  const previous = { current: undefined as string | undefined };
  focusParticipant(previous, "ana", cancel, () => undefined);
  expect(cancel.focus).toHaveBeenCalledOnce();
  focusParticipant(previous, undefined, null, id => id === "ana" ? participant : undefined);
  expect(participant.focus).toHaveBeenCalledOnce();
});
