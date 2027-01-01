import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Stage } from "./stage";

vi.stubGlobal("window", { innerWidth: 390 });
vi.stubGlobal("document", { activeElement: null });
vi.stubGlobal("HTMLElement", class {});

it.each([
  ["a button under the finger losing its capture", false, 1],
  ["the stage itself losing its capture", true, 0],
])("handles a swipe down with %s", (_, own, closes) => {
  const close = vi.fn();
  let done = false;
  function Swipe() {
    const stage = Stage({ close, move: vi.fn(), children: null } as unknown as Parameters<typeof Stage>[0]);
    if (done) return stage;
    done = true;
    const closest = () => null;
    const currentTarget = { closest, style: {}, setPointerCapture: vi.fn() };
    const send = (type: string, clientY: number, timeStamp: number, target: object = currentTarget) => ({
      type, clientX: 195, clientY, timeStamp, target, currentTarget, pointerId: 1, isPrimary: true, button: 0, preventDefault: vi.fn(),
    });
    stage.props.onPointerDown(send("pointerdown", 300, 0));
    stage.props.onPointerMove(send("pointermove", 400, 50));
    stage.props.onLostPointerCapture(send("lostpointercapture", 400, 51, own ? currentTarget : { closest }));
    stage.props.onPointerUp(send("pointerup", 640, 200));
    return stage;
  }
  renderToStaticMarkup(<Swipe />);
  expect(close).toHaveBeenCalledTimes(closes);
});

it.each([
  ["tap", 1, 2, true, "reveal"],
  ["downward swipe", 0, 100, true, "close"],
  ["left swipe", -100, 0, true, "next"],
  ["right swipe", 100, 0, true, "previous"],
  ["short drag", 15, 0, true, "none"],
  ["swipe without intermediate events", -100, 0, false, "next"],
])("handles a %s starting on the view-once button", (_, dx, dy, sendMove, expected) => {
  const actions: string[] = [];
  function Gesture() {
    const stage = Stage({
      close: () => actions.push("close"),
      move: step => { actions.push(step === 1 ? "next" : "previous"); return true; },
      children: <button onClick={() => actions.push("reveal")}>Ver una vez</button>,
    });
    const target = { closest: (selector: string) => selector === "[data-reveal]" ? {} : null };
    const currentTarget = { style: {}, setPointerCapture: vi.fn() };
    const down = { target, currentTarget, clientX: 195, clientY: 300, pointerId: 1, isPrimary: true, button: 0, timeStamp: 0 };
    const end = { ...down, clientX: 195 + dx, clientY: 300 + dy };
    stage.props.onPointerDown(down);
    if (sendMove) stage.props.onPointerMove({ ...end, timeStamp: 50 });
    stage.props.onPointerUp({ ...end, type: "pointerup", timeStamp: 200 });
    const stopPropagation = vi.fn();
    stage.props.onClickCapture({ detail: 1, stopPropagation, preventDefault: vi.fn() });
    if (!stopPropagation.mock.calls.length) stage.props.children[0].props.onClick();
    return null;
  }
  renderToStaticMarkup(<Gesture />);
  expect(actions).toEqual(expected === "none" ? [] : [expected]);
});
