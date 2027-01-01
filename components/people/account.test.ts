import { expect, it } from "vitest";
import { profileAccount } from "./profile-account";

const viewer = { id: "a", email: "a@example.test", theme: "dark" as const };

it("only passes account fields to the viewer's own profile", () => {
  expect(profileAccount("b", viewer)).toBeUndefined();
  expect(profileAccount("a", undefined)).toBeUndefined();
  expect(profileAccount("a", viewer)).toEqual({ email: viewer.email, theme: "dark" });
});
