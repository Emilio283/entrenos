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
