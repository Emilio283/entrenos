import { expect, it, vi } from "vitest";
import { editMoved } from "./done";

it("clears the receipt before opening the destination editor", () => {
  const close = vi.fn();
  const router = { push: vi.fn(), replace: vi.fn() };
  editMoved("b", "w", false, close, router);
  expect(close).toHaveBeenCalledBefore(router.push);
  expect(router.push).toHaveBeenCalledWith("/g/b?edit=w");
});
