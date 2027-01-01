import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Bell } from "./bell";
import { closeDialog } from "../ui/overlay";

vi.mock("../group/context", () => ({ useGroup: () => ({}) }));

it("labels the sidebar trigger as a collapsed dialog", () => {
  const html = renderToStaticMarkup(<Bell label />);
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).toContain('aria-expanded="false"');
});

it("closes the modal before focusing the trigger without scrolling", () => {
  const close = vi.fn();
  const focus = vi.fn();
  closeDialog({ close }, { focus, isConnected: true });
  expect(close).toHaveBeenCalledBefore(focus);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  closeDialog({ close }, { focus, isConnected: false });
  expect(focus).toHaveBeenCalledOnce();
});
