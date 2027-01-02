import { expect, it } from "vitest";
import { pendingWork } from "./leave";

const panel = (...matches: string[]) => ({
  querySelector: (selector: string) => matches.includes(selector) ? {} as Element : null,
});
const saving = '[data-draft][aria-busy="true"]';
const unsaved = "[data-draft]:not([data-untouched])";

it("tells saving from unsaved and from nothing to lose", () => {
  expect(pendingWork(panel(saving, unsaved))).toBe("saving");
  expect(pendingWork(panel(unsaved))).toBe("unsaved");
  expect(pendingWork(panel())).toBeUndefined();
});
