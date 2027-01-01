import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Bell } from "./bell";

const focus = vi.fn();
vi.mock("../group/context", () => ({ useGroup: () => ({}) }));
vi.mock("../ui/sheet", () => ({
  Sheet({ anchor, onClose }: { anchor: { current: unknown }; onClose: () => void }) {
    anchor.current = { focus };
    onClose();
    return null;
  },
}));

it("returns focus to the sidebar trigger on sheet dismissal without scrolling", () => {
  const html = renderToStaticMarkup(<Bell label />);
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).toContain('aria-expanded="false"');
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
});
