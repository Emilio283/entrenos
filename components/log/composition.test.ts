import { expect, it, vi } from "vitest";
import { saveWorkout, type Draft } from "@/lib/client/workouts";
import { submitDraft } from "./submit";
import { Writing } from "./writing";

const state = vi.hoisted(() => ({ composition: undefined as string | undefined }));
vi.mock("react", () => ({
  useLayoutEffect: () => {},
  useRef: () => ({ current: null }),
  useState: () => [state.composition, (text: string) => { state.composition = text; }],
}));
vi.mock("@/components/language", () => ({ useText: () => ({ t: { post: {} }, locale: "es" }) }));
vi.mock("@/lib/client/workouts", () => ({ saveWorkout: vi.fn() }));

it("submits the composing word when choosing a type before compositionend", async () => {
  const draft: Draft = { id: "w", people: ["me"], type: "otro", photo: null, once: false };
  const field = () => Writing({ value: draft.note, change: note => { draft.note = note; } }).props.children[0].props;
  field().onCompositionStart();
  field().onChange({ currentTarget: { value: "Piernas" } });
  await submitDraft("g", "me", { ...draft, type: "gym" });
  expect(saveWorkout).toHaveBeenCalledWith("g", expect.objectContaining({ note: "Piernas", type: "gym" }));
});
