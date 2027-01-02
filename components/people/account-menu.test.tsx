import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { AccountMenu } from "./account-menu";
import { usePreferences } from "./use-preferences";

vi.mock("./use-preferences", () => ({ usePreferences: vi.fn(() => ({ failed: true })) }));

it("unmounts preference errors with the account menu", () => {
  const viewer = { name: "A", email: "a@example.invalid", photo: null, language: null, theme: null, past: false, change: "/" };
  const render = (open: boolean) => renderToStaticMarkup(<AccountMenu viewer={viewer} open={open} show={vi.fn()} />);
  expect(render(true)).toContain('role="alert"');
  render(false);
  expect(usePreferences).toHaveBeenCalledOnce();
});
