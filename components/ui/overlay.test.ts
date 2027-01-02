import { expect, it, vi } from "vitest";
import { Overlay } from "./overlay";

vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useRef: () => ({ current: null }),
  useLayoutEffect: vi.fn(),
}));
vi.mock("../language", () => ({ useText: () => ({ t: { ui: {} } }) }));
vi.mock("./use-keyboard", () => ({ useKeyboard: vi.fn() }));
vi.mock("./track-back", () => ({ useOverlayBack: vi.fn() }));

it.each([[true, 1], [false, 0]])("opens again after the browser closed it only while in use: %s", (active, times) => {
  const showModal = vi.fn();
  const dialog = Overlay({ active, kind: "panel", title: "People", onClose: vi.fn(), children: null });
  dialog.props.onClose({ currentTarget: { isConnected: true, open: false, showModal } });
  expect(showModal).toHaveBeenCalledTimes(times);
});
