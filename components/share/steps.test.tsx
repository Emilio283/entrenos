import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useSteps, savedChanges } from "./steps";
import { travel } from "./motion";
import { WhatsApp } from "./whatsapp";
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
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  try {
    const shell = { animate: vi.fn() };
    for (const entering of [true, false]) travel(shell as unknown as HTMLElement, entering);
    expect(shell.animate).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
