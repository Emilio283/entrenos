import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ForYou } from "./for-you";

vi.mock("../ui/use-refresh", () => ({ useRefresh: () => vi.fn() }));

const send = vi.fn();
let root: ReturnType<typeof createRoot>;
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  send.mockReset();
});

function mount() {
  const doc = Object.assign(new EventTarget(), { documentElement: { dataset: {} } });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} }));
  vi.stubGlobal("fetch", send.mockReturnValue(new Promise(() => {})));
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  root = createRoot(host as unknown as HTMLElement);
  let field!: ReturnType<typeof ForYou>["props"];
  let bell!: ReturnType<typeof ForYou>["props"];
  function Page() {
    const props = { id: "g", muted: false, line: "Old" };
    const parts = ForYou(props).props.children;
    bell = parts[1].props.children[1].props;
    field = parts[2].props.children[1].props;
    return null;
  }
  act(() => root.render(<Page />));
  const target = { value: "Old", blur: () => field.onBlur({ target }) };
  return {
    type: (value: string) => act(() => { target.value = value; field.onChange({ target }); }),
    blur: () => act(target.blur),
    press: (on: boolean) => act(async () => { bell.onChange(on); }),
    get on() { return bell.checked; },
    escape: () => act(() => field.onKeyDown({ key: "Escape", currentTarget: target, nativeEvent: {}, preventDefault() {}, stopPropagation() {} })),
    hide: () => act(() => { window.dispatchEvent(new Event("pagehide")); }),
    back: () => act(() => root.render(null)),
  };
}

it.each(["back", "hide", "blur"] as const)("sends even an emptied phrase once on %s", leave => {
  const page = mount();
  page.type("");
  page[leave]();
  page.hide();
  page.back();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][1].keepalive).toBe(true);
  expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({ group: "g", line: "" });
});

it("does not save unchanged or cancelled typing", () => {
  const page = mount();
  page.type("Old");
  page.blur();
  page.type("Discard");
  page.escape();
  page.back();
  expect(send).not.toHaveBeenCalled();
});

it.each([200, 500])("Back sends B only after A answers with %i", async status => {
  const page = mount();
  const first = Promise.withResolvers<Response>();
  send.mockReturnValueOnce(first.promise);
  page.type("A");
  page.blur();
  page.type("B");
  page.back();
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => first.resolve(new Response(null, { status })));
  expect(send.mock.calls.map(([, options]) => JSON.parse(options.body))).toEqual([
    { group: "g", line: "A" }, { group: "g", line: "B" },
  ]);
});

it.each(["pagehide", "visibilitychange"])("flushes only the newest queued phrase on %s after Back", event => {
  const page = mount();
  page.type("A");
  page.blur();
  page.type("B");
  page.blur();
  page.type("");
  page.back();
  expect(send).toHaveBeenCalledTimes(1);
  if (event === "pagehide") page.hide();
  else {
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }
  page.hide();
  expect(send.mock.calls.map(([, options]) => JSON.parse(options.body).line)).toEqual(["A", ""]);
});

it("does not repeat a pending save when cancelling a newer edit", () => {
  const page = mount();
  page.type("First");
  page.blur();
  page.type("Discard");
  page.escape();
  page.hide();
  page.back();
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(send.mock.calls[0][1].body).line).toBe("First");
});

it("stores the last press of the bell switch last, and shows it at once", async () => {
  const page = mount();
  const first = Promise.withResolvers<Response>();
  send.mockReturnValueOnce(first.promise).mockResolvedValue(Response.json({}));
  await page.press(false);
  await page.press(true);
  expect(page.on).toBe(true);
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => first.resolve(Response.json({})));
  expect(send.mock.calls.map(([, init]) => JSON.parse(init.body).muted)).toEqual([true, false]);
  expect(page.on).toBe(true);
});

it("puts the bell switch back when it could not be stored", async () => {
  const page = mount();
  send.mockResolvedValue(Response.json({}, { status: 500 }));
  await page.press(false);
  expect(page.on).toBe(true);
});
