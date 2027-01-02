import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { PreferenceSaves, usePreferenceSaves } from "../people/save-notice";
import { LanguageProvider } from "../language";
import { ForYou } from "./for-you";

vi.mock("../ui/use-refresh", () => ({ useRefresh: () => vi.fn() }));

const send = vi.fn();
let root: ReturnType<typeof createRoot>;
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  send.mockReset();
});

function mount(language: "en" | "es" = "en") {
  const doc = Object.assign(new EventTarget(), { documentElement: { dataset: {} } });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} }));
  vi.stubGlobal("fetch", send.mockReturnValue(new Promise(() => {})));
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  root = createRoot(host as unknown as HTMLElement);
  let field!: ReturnType<typeof ForYou>["props"];
  let retry: React.JSX.Element | undefined;
  let message: string | undefined;
  let bell!: ReturnType<typeof ForYou>["props"];
  let saves!: NonNullable<ReturnType<typeof usePreferenceSaves>>;
  let line = "Old";
  function Page() {
    saves = usePreferenceSaves()!;
    const props = { id: "g", person: "a", muted: false, line };
    const parts = ForYou(props).props.children;
    retry = parts[4];
    message = parts[3] ? parts[3].props.children : undefined;
    bell = parts[1].props.children[1].props;
    field = parts[2].props.children[1].props;
    return null;
  }
  const show = (visible: boolean) => root.render(<LanguageProvider language={language} theme={null}>
    <PreferenceSaves person="a">{visible && <Page />}</PreferenceSaves>
  </LanguageProvider>);
  act(() => show(true));
  const target = { value: "Old", blur: () => field.onBlur({ target }) };
  return {
    saves,
    type: (value: string) => act(() => { target.value = value; field.onChange({ target }); }),
    blur: () => act(target.blur),
    press: (on: boolean) => act(async () => { bell.onChange(on); }),
    get on() { return bell.checked; },
    escape: () => act(() => field.onKeyDown({ key: "Escape", currentTarget: target, nativeEvent: {}, preventDefault() {}, stopPropagation() {} })),
    hide: () => act(() => { window.dispatchEvent(new Event("pagehide")); }),
    back: () => act(() => show(false)),
    review: (stored = "Old") => act(async () => {
      line = stored;
      saves.review(saves.snapshot()[0], "g");
      show(true);
    }),
    get value() { return field.value; },
    get retry() { return retry; },
    get message() { return message; },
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
  expect(page.saves.snapshot()).toEqual([]);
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

it.each([false, true])("preserves an empty phrase after Back without retrying (online: %s)", async online => {
  const page = mount();
  vi.stubGlobal("navigator", { onLine: online });
  const reply = Promise.withResolvers<Response>();
  send.mockReturnValueOnce(reply.promise);
  page.type("");
  page.back();
  await act(async () => reply.reject(new TypeError("lost")));
  expect(send).toHaveBeenCalledOnce();
  expect(page.saves.snapshot()).toEqual([{ person: "a", group: "g", value: "", uncertain: online }]);
});

it.each([
  ["a lost answer", () => Promise.reject(new TypeError("lost")), "We couldn’t confirm the save."],
  ["a server error", () => Promise.resolve(Response.json({}, { status: 500 })), "Couldn’t save. Check your connection and try again."],
])("words %s in the field as what is known", async (_, answer, message) => {
  const page = mount();
  vi.stubGlobal("navigator", { onLine: true });
  send.mockImplementationOnce(answer);
  page.type("New");
  page.blur();
  await act(async () => {});
  expect(page.message).toBe(message);
});

it("sends again on Retry although the phrase was stored, and the notice goes", async () => {
  const page = mount();
  vi.stubGlobal("navigator", { onLine: true });
  send.mockRejectedValueOnce(new TypeError("lost")).mockResolvedValueOnce(Response.json({}));
  page.type("New");
  page.back();
  await act(async () => {});
  await page.review("New");
  await act(async () => page.retry!.props.onClick());
  expect(send).toHaveBeenCalledTimes(2);
  expect(page.message).toBeUndefined();
  expect(page.saves.snapshot()).toEqual([]);
});

it("sends the old phrase after a lost answer, but not after a refused save", async () => {
  const page = mount();
  vi.stubGlobal("navigator", { onLine: true });
  send.mockRejectedValueOnce(new TypeError("lost")).mockResolvedValue(Response.json({}, { status: 500 }));
  page.type("New");
  page.blur();
  await act(async () => {});
  page.type("Old");
  page.blur();
  await act(async () => {});
  expect(send).toHaveBeenCalledTimes(2);
  expect(page.saves.snapshot()).toHaveLength(1);
  page.type("Old");
  page.blur();
  expect(send).toHaveBeenCalledTimes(2);
  expect(page.message).toBeUndefined();
  expect(page.saves.snapshot()).toEqual([]);
});

it("Review restores the exact field and waits for an explicit retry", async () => {
  const page = mount();
  const text = "  Run\n🏃";
  send.mockResolvedValueOnce(Response.json({}, { status: 500 })).mockResolvedValueOnce(Response.json({}));
  page.type(text);
  page.back();
  await act(async () => {});
  await page.review();
  expect(page.value).toBe(text);
  expect(send).toHaveBeenCalledOnce();
  page.back();
  expect(send).toHaveBeenCalledOnce();
  await page.review();
  await act(async () => page.retry!.props.onClick());
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1][1].body).toBe(send.mock.calls[0][1].body);
  expect(page.saves.snapshot()).toEqual([]);
});

it.each([
  ["en", "Your WhatsApp message wasn’t saved."],
  ["es", "No se guardó tu frase de WhatsApp."],
] as const)("a refused phrase remains editable without Retry in %s", async (language, message) => {
  const page = mount(language);
  send.mockResolvedValueOnce(Response.json({ error: "forbidden" }, { status: 403 }));
  page.type("Hi");
  page.blur();
  await act(async () => {});
  expect(page.message).toBe(message);
  page.back();
  await page.review();
  expect(page.value).toBe("Hi");
  expect(page.message).toBe(message);
  expect(page.retry).toBeFalsy();
  expect(send).toHaveBeenCalledOnce();
});

it("keeps the bell failure separate from refused phrase wording", async () => {
  const page = mount();
  send.mockResolvedValueOnce(Response.json({ error: "forbidden" }, { status: 403 }));
  await page.press(false);
  expect(page.message).toBe("Couldn’t save. Check your connection and try again.");
});
