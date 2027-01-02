import { expect, it, vi } from "vitest";
import { finishField, profileAccount } from "./profile-account";

const viewer = { id: "a", email: "a@example.test", theme: "dark" as const };

it("only passes account fields to the viewer's own profile", () => {
  expect(profileAccount("b", viewer)).toBeUndefined();
  expect(profileAccount("a", undefined)).toBeUndefined();
  expect(profileAccount("a", viewer)).toEqual({ email: viewer.email, theme: "dark" });
});

it.each(["Enter", "Escape"])("%s finishes editing before the settings sheet handles the key", key => {
  const clear = vi.fn();
  const save = vi.fn();
  const input = { required: true, value: "new", defaultValue: "old", blur() { save(this.value); } };
  const event = { key, nativeEvent: {}, currentTarget: input, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  finishField(event as unknown as React.KeyboardEvent<HTMLInputElement>, clear);
  expect(save).toHaveBeenCalledWith(key === "Escape" ? "old" : "new");
  expect(clear).toHaveBeenCalledTimes(key === "Escape" ? 1 : 0);
  expect(event.stopPropagation).toHaveBeenCalled();
});
