import { expect, it, vi } from "vitest";
import { closeDialog, trackInput } from "./close-dialog";
import styles from "./close-dialog.module.css";

it("keeps pointer focus quiet until the first keyboard navigation, including on return", () => {
  const classes = new Set<string>();
  const page = Object.assign(new EventTarget(), {
    body: { classList: { toggle: (name: string, on: boolean) => on ? classes.add(name) : classes.delete(name) } },
    activeElement: Object.assign(new EventTarget(), { classList: { add: vi.fn(), remove: vi.fn() } }),
  });
  vi.stubGlobal("document", page);
  try {
    trackInput(page as unknown as Document);
    for (const key of ["ArrowDown", "Tab"]) {
      page.dispatchEvent(new Event("pointerdown"));
      expect([...classes]).toEqual([styles.pointer]);
      closeDialog({ close: vi.fn() });
      expect(page.activeElement.classList.add).toHaveBeenCalledWith(styles.returned);
      page.dispatchEvent(Object.assign(new Event("keydown"), { key }));
      expect([...classes]).toEqual([styles.keyboard]);
      page.activeElement.dispatchEvent(new Event("blur"));
      expect(page.activeElement.classList.remove).toHaveBeenCalledWith(styles.returned);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
