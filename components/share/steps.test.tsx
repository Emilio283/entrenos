import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useSteps, savedChanges } from "./steps";
import { axis, complete, distance, settle, resetSwipe } from "./motion";
import { repeatTap, WhatsApp } from "./whatsapp";
import { trackBack } from "@/components/ui/track-back";

vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "a" }) }));

const group = { id: "a", name: "Club", sentence: "Original", list: "A 1", photo: undefined,
  line: "Pinned", once: false, fromNote: false,
  style: { line: "Pinned", photo: true, list: true } };

it("returns to Done without losing either field or mixing groups", () => {
  let turn = 0;
  function Flow() {
    const steps = useSteps();
    const draft = steps.draft(group);
    switch (turn++) {
      case 0:
        expect(steps.open).toBe(false);
        steps.enter();
        break;
      case 1:
        expect(steps.open).toBe(true);
        expect(draft.line).toBe("Pinned");
        steps.edit(group, { sentence: "Custom", line: "Today" });
        steps.back();
        break;
      case 2:
        expect(steps.open).toBe(false);
        steps.enter();
        break;
      default:
        expect(draft).toMatchObject({ sentence: "Custom", line: "Today" });
        expect(steps.draft({ ...group, id: "b" }).line).toBe("Pinned");
        expect(steps.draft({ ...group, id: "c", line: "Note", fromNote: true })).toMatchObject({ line: "Note", pinned: false });
        expect(steps.draft({ ...group, once: true, line: "" }).line).toBe("");
    }
    return null;
  }
  renderToStaticMarkup(<Flow />);
  expect(turn).toBe(4);
});

it("does not replace a saved line when typing or changing message options", () => {
  expect(savedChanges({ line: "Today" }, "Today")).toBeUndefined();
  expect(savedChanges({ photo: false }, "Today")).toEqual({ photo: false });
  expect(savedChanges({ pinned: true }, "Today")).toEqual({ line: "Today" });
});

it("Back leaves the desktop Done step mounted", async () => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), { scrollTo: vi.fn() }));
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  vi.stubGlobal("history", { state: null, back: vi.fn(), pushState(state: unknown) { Object.assign(this, { state }); } });
  try {
    const done = vi.fn();
    const finish = trackBack(done);
    const first = history.state;
    const back = vi.fn(() => release());
    const release = trackBack(back);
    Object.assign(history, { state: first });
    window.dispatchEvent(new Event("popstate"));
    await Promise.resolve();
    expect(back).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
    finish();
    await Promise.resolve();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("renders one WhatsApp control and no nested dialog on Done", () => {
  const post = { id: "w", createdAt: "", date: "", type: "gym", photos: [], notes: [], people: [], mine: true };
  const html = renderToStaticMarkup(<WhatsApp source={undefined} post={post}><main>Done</main></WhatsApp>);
  expect(html).not.toContain("<dialog");
  expect(html.match(/<button /g)).toHaveLength(2);
  expect(html).toContain('data-send="false"');
  expect(html).not.toContain('data-send="true"');
  expect(html).toMatch(/<section[^>]*inert/);
});

it("does not start an animation in either direction with reduced motion", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  try {
    for (const dx of [120, -120]) expect(distance(dx)).toBe(0);
    expect(complete(120, 390)).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("asks only for unsent changes and unpinned lines, across groups", () => {
  const other = { ...group, id: "b" };
  let turn = 0;
  function Flow() {
    const steps = useSteps();
    const sample = steps.unsaved([group, other]);
    switch (turn++) {
      case 0:
        expect(sample).toBeUndefined();
        steps.edit(other, { sentence: "Updated" });
        break;
      case 1:
        expect(sample).toBe("Updated");
        steps.edit(other, { sentence: group.sentence });
        break;
      case 2:
        expect(sample).toBeUndefined();
        steps.edit(group, { line: "My line" });
        break;
      case 3:
        expect(sample).toBe("My line");
        steps.edit(group, { saved: "My line", manual: true });
        break;
      case 4:
        expect(sample).toBeUndefined();
        steps.edit(group, { sentence: "Sent" });
        break;
      case 5:
        expect(sample).toBe("Sent");
        steps.delivered(group.id, steps.draft(group));
        break;
      default:
        expect(sample).toBeUndefined();
    }
    return null;
  }
  renderToStaticMarkup(<Flow />);
  expect(turn).toBe(7);
});

it("ignores small and vertical gestures and resists moving past the message", () => {
  expect(axis(8, 2)).toBeUndefined();
  expect(axis(10, 9)).toBe("vertical");
  expect(axis(10, 8)).toBe("horizontal");
  expect(distance(-100, false)).toBe(-16);
  expect(distance(100, false)).toBe(100);
});

it("returns one step only after a right swipe beyond the capped threshold", () => {
  expect(complete(-120, 390)).toBe(false);
  expect(complete(96, 390)).toBe(false);
  expect(complete(97, 390)).toBe(true);
  expect(complete(82, 300)).toBe(true);
});

it("holds the release position until the receipt takes over and resets cancelled drags immediately", () => {
  const removeProperty = vi.fn();
  const node = { style: { removeProperty }, dataset: { dragging: "" } } as unknown as HTMLElement;
  settle(node, true);
  expect(removeProperty).not.toHaveBeenCalled();
  resetSwipe(node);
  expect(removeProperty).toHaveBeenCalledWith("--drag");
  settle(node, false);
  expect(removeProperty).toHaveBeenCalledTimes(2);
  expect(node.dataset.returning).toBe("");
});

it("ignores a repeated tap in the WhatsApp trigger area but allows keyboard and deliberate sends", () => {
  const tap = { clientX: 40, clientY: 804, detail: 1, timeStamp: 100 };
  expect(repeatTap(tap, { ...tap, clientX: 42, timeStamp: 390 })).toBe(true);
  expect(repeatTap(tap, { ...tap, clientX: 190 })).toBe(false);
  expect(repeatTap(tap, { ...tap, timeStamp: 650 })).toBe(false);
  expect(repeatTap(tap, { ...tap, detail: 0 })).toBe(false);
});
