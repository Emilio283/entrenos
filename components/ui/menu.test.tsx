import { Pencil, Trash2 } from "lucide-react";
import { expect, it, vi } from "vitest";
import { Menu } from "./menu";

vi.mock("./disclosure", () => ({ useDisclosure: vi.fn() }));
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useId: () => "menu",
  useLayoutEffect: vi.fn(),
  useRef: () => ({ current: null }),
  useState: () => ["", vi.fn()],
}));

it("focuses the trigger before edit or delete captures the return focus", () => {
  const focus = vi.fn();
  const onSelect = vi.fn();
  const items = [Pencil, Trash2].map(icon => ({ icon, label: icon.displayName!, onSelect }));
  const [trigger, panel] = Menu({ label: "Options", items })!.props.children;
  trigger.props.ref.current = { focus };
  for (const row of panel.props.children.props.children) {
    row.props.onClick();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(focus).toHaveBeenCalledBefore(onSelect);
    vi.clearAllMocks();
  }
});
