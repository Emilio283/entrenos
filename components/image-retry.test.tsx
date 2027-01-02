import { updatePast } from "@/app/historial/actions";
import { Slide } from "./viewer/slide";
import { markConsumed, useConsumed } from "./news/consumed";
import { usePhotoInfo } from "./news/thumbnail";
import { act, Children, isValidElement, useLayoutEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Past } from "@/app/historial/past";
import { ReadFailure } from "./responses/responses";
import { Comments } from "./responses/comments";
import { useThread } from "./responses/use-thread";
import { ImagePage, MissingImages } from "./image-retry";
import { WorkoutImage } from "./post/workout-image";
import { LeavePage } from "./ui/leave";
import { LanguageProvider } from "./language";
import { usePicture } from "./viewer/use-picture";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/app/historial/actions", () => ({ updatePast: vi.fn() }));
vi.mock("./group/context", () => ({ useGroup: () => ({ id: "g", me: { id: "me" }, members: [], history: [] }) }));
vi.mock("./group/types", () => ({ useTypes: () => ({ nameOf: () => "Gym" }) }));

let root: ReturnType<typeof createRoot>;
let doc: EventTarget & { hidden: boolean };
const photo = "/api/photos/a";
const type = "/gym.jpg";
const status = vi.fn<(url: string) => number>();

beforeEach(() => {
  doc = Object.assign(new EventTarget(), { hidden: false });
  const browser = Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {}, clearTimeout,
    matchMedia: () => Object.assign(new EventTarget(), { matches: true }) });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", browser);
  vi.stubGlobal("location", new URL("https://example.test/"));
  status.mockReturnValue(0);
  vi.spyOn(performance, "getEntriesByName").mockImplementation(url =>
    [{ responseStatus: status(url) } as PerformanceResourceTiming]);
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  root = createRoot(host as unknown as HTMLElement);
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function thumbnail(indicator: true | "gallery") {
  const missing = new Set<string>();
  let image: { src: string; onError: () => void } | undefined;
  function Frame() {
    const view = WorkoutImage({ indicator, photo: "a", fallback: type });
    const children = isValidElement<{ children: ReactNode }>(view) ? view.props.children : null;
    const first = Children.toArray(children)[0];
    image = isValidElement<NonNullable<typeof image>>(first) ? first.props : undefined;
    return null;
  }
  function show(active: boolean, key = "a") {
    act(() => root.render(<MissingImages value={missing}><ImagePage value={active}>
      <Frame key={key} />
    </ImagePage></MissingImages>));
  }
  show(true);
  return { show, src: () => image?.src, fail: () => act(() => image!.onError()) };
}

it.each([true, "gallery"] as const)("recovers the original after both sources fail, without a timer (%s)", indicator => {
  const tile = thumbnail(indicator);
  for (const event of ["online", "visibilitychange", "pageshow"]) {
    expect(tile.src()).toBe(photo);
    tile.fail();
    expect(tile.src()).toBe(type);
    tile.fail();
    doc.hidden = true;
    act(() => { doc.dispatchEvent(new Event("visibilitychange")); });
    expect(tile.src()).toBeUndefined();
    doc.hidden = false;
    act(() => { (event === "visibilitychange" ? doc : window).dispatchEvent(new Event(event)); });
  }
  expect(tile.src()).toBe(photo);
});

it("waits until the retained leaf is shown and retries once without an online event", () => {
  const tile = thumbnail("gallery");
  tile.fail();
  tile.show(false);
  act(() => { window.dispatchEvent(new Event("online")); });
  expect(tile.src()).toBe(type);
  tile.show(true);
  expect(tile.src()).toBe(photo);
  tile.fail();
  tile.show(true);
  expect(tile.src()).toBe(type);
});

it.each([403, 404])("keeps the type after a %i even across remounts, but retries the type", code => {
  status.mockImplementation(url => url.endsWith(photo) ? code : 503);
  const tile = thumbnail("gallery");
  tile.fail();
  tile.fail();
  act(() => { window.dispatchEvent(new Event("online")); });
  expect(tile.src()).toBe(type);
  tile.show(false);
  tile.show(true, "remount");
  expect(tile.src()).toBe(type);
});

it("checks a failed local image once when the browser omits the HTTP status", async () => {
  vi.mocked(performance.getEntriesByName).mockReturnValue([]);
  vi.stubGlobal("navigator", { onLine: true });
  const fetch = vi.fn().mockResolvedValue({ status: 404 });
  vi.stubGlobal("fetch", fetch);
  const tile = thumbnail("gallery");
  tile.fail();
  await act(async () => {});
  act(() => { window.dispatchEvent(new Event("online")); });
  expect(fetch).toHaveBeenCalledExactlyOnceWith(location.origin + photo, { method: "HEAD" });
  expect(tile.src()).toBe(type);
});

it.each([0, 403, 404])("retries only transient viewer failures (%i) and never requests a once photo", async code => {
  status.mockReturnValue(code);
  const decode = vi.fn().mockRejectedValueOnce(new Error("failed")).mockResolvedValue(undefined);
  vi.stubGlobal("Image", class {
    src = "";
    decode() { return decode(this.src); }
  });
  const post = { id: "w", type: "gym", date: "", createdAt: "", people: ["a"], photos: [], notes: [], mine: false };
  const slides = ["a", "private"].map((id, i) => ({
    post, id, photo: { id, by: "a", once: i === 1, opened: false, seenBy: [] },
  }));
  function Viewer({ target }: { target: number }) {
    usePicture(slides, target);
    return null;
  }
  await act(async () => root.render(<Viewer target={0} />));
  expect(decode).toHaveBeenCalledExactlyOnceWith(photo);
  await act(async () => { window.dispatchEvent(new Event("online")); });
  await act(async () => root.render(<Viewer target={1} />));
  await act(async () => { doc.dispatchEvent(new Event("visibilitychange")); });
  await act(async () => root.render(<Viewer target={0} />));
  expect(decode.mock.calls).toEqual(code ? [[photo]] : [[photo], [photo]]);
});

it.each([["es", "No se pudo cargar la foto."], ["en", "Couldn’t load the photo."]] as const)(
  "shows the %s viewer error only between a failed decode and its retry", async (language, message) => {
    Object.assign(doc, { documentElement: { dataset: {} } });
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    const decode = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    vi.stubGlobal("Image", class {
      src = "";
      setAttribute = vi.fn();
      decode() { return decode(this.src); }
    });
    const post = { id: "w", type: "gym", date: "", createdAt: "", people: ["a"], photos: [], notes: [], mine: false };
    const slides = [{ post, id: "a", photo: { id: "a", by: "a", once: false, opened: false, seenBy: [] } }];
    const replaceChildren = vi.fn();
    const node = { replaceChildren } as unknown as HTMLSpanElement;
    function Viewer() {
      const { frame } = usePicture(slides, 0);
      useLayoutEffect(() => { frame(node); }, [frame]);
      return null;
    }
    await act(async () => root.render(<LanguageProvider language={language} theme={null}><Viewer /></LanguageProvider>));
    expect(replaceChildren).toHaveBeenLastCalledWith("");
    await act(async () => first.reject(new Error("offline")));
    expect(replaceChildren).toHaveBeenLastCalledWith(message);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(replaceChildren).toHaveBeenLastCalledWith("");
    await act(async () => second.resolve());
    expect(replaceChildren).toHaveBeenLastCalledWith(expect.objectContaining({ src: photo }));
    expect(decode.mock.calls).toEqual([[photo], [photo]]);
  },
);

function historyStack(width = 390) {
  const media = Object.assign(new EventTarget(), { matches: width >= 900 });
  Object.assign(window, {
    matchMedia: () => media,
    scrollX: 0, scrollY: 500,
    scrollTo: vi.fn(({ top }: ScrollToOptions) => Object.assign(window, { scrollY: top })),
  });
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => frames.push(run));
  const paint = () => frames.splice(0).forEach(run => run());
  const stack: unknown[] = [null];
  const history = {
    get state() { return stack.at(-1); },
    pushState: (state: unknown) => stack.push(state),
    back() { this.go(-1); },
    go(delta: number) {
      stack.splice(delta);
      window.dispatchEvent(new Event("popstate"));
    },
  };
  vi.stubGlobal("history", history);
  Object.assign(window, { history });
  return { stack, history, paint, resize() {
    media.matches = !media.matches;
    media.dispatchEvent(new Event("change"));
    window.dispatchEvent(new Event("resize"));
  } };
}

it("restores the selected past workout photo after a failed load without reopening it", async () => {
  const { history } = historyStack();
  const groups = [{ id: "g", name: "Club", types: [], rows: [{ id: "w", date: "2026-01-02", type: "gym", photo: "old" }] }];
  let page: ReturnType<typeof Past>;
  function History() {
    page = Past({ groups });
    return null;
  }
  const cover = () => page.props.children.props.children[1].props.children;
  act(() => root.render(<History />));
  act(() => page.props.children.at(-1).at(-1).props.children.props.onClick());
  expect(cover().props.src).toBe("/historial/foto/old");
  act(() => cover().props.onError?.({ currentTarget: { src: cover().props.src } }));
  expect(cover().props.src).toBeUndefined();
  expect(renderToStaticMarkup(cover())).toContain("Couldn’t load the photo.");
  act(() => { window.dispatchEvent(new Event("online")); });
  expect(cover().props.src).toBe("/historial/foto/old");
  await act(async () => history.back());
});

it("reloads failed viewer comments on reconnect without submitting or clearing the draft", async () => {
  const post = { id: "w", type: "gym", date: "", createdAt: "", people: ["me"], photos: [], notes: [], mine: true };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ count: 0, comments: [] }))
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(Response.json({ count: 1, comments: [{ id: "c", text: "Hi", by: "a" }] }));
  vi.stubGlobal("fetch", fetch);
  let thread: ReturnType<typeof useThread>;
  let field: React.JSX.Element;
  function Viewer() {
    thread = useThread(post, true);
    const form = Comments({ thread, notes: thread.data?.comments ?? [], full: true, open: true,
      ask: vi.fn(), show: vi.fn(), children: null }).props.children.at(-1);
    field = form.props.children[0];
    return null;
  }
  await act(async () => root.render(<Viewer />));
  act(() => field.props.onChange({ target: { value: "Still writing" } }));
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(thread!.failed).toBe("read");
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(thread!.failed).toBeUndefined();
  expect(thread!.data?.comments?.[0].text).toBe("Hi");
  expect(field!.props.value).toBe("Still writing");
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it.each([
  ["offline", false, "Offline"],
  ["server", true, "Couldn’t load"],
  ["unknown", undefined, "Couldn’t load"],
] as const)("labels a failed viewer read (%s) and tracks connection changes", async (cause, onLine, label) => {
  const post = { id: "read", type: "gym", date: "", createdAt: "", people: ["me"], photos: [], notes: [], mine: true };
  vi.stubGlobal("navigator", { onLine });
  const fetch = cause === "server" ? vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
    : vi.fn().mockRejectedValue(new TypeError("fetch failed"));
  vi.stubGlobal("fetch", fetch);
  let message: string | undefined;
  function Row() {
    const row = ReadFailure({ retry: vi.fn() });
    message = row.props.children[0].props.children;
    return null;
  }
  function Viewer() {
    const thread = useThread(post, true);
    return thread.failed === "read" ? <Row /> : null;
  }
  await act(async () => root.render(<Viewer />));
  expect(message).toBe(label);
  vi.stubGlobal("navigator", { onLine: false });
  act(() => { window.dispatchEvent(new Event("offline")); });
  expect(message).toBe("Offline");
  vi.stubGlobal("navigator", { onLine: true });
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(message).toBe("Couldn’t load");
});

it.each([
  ["another tab", 403, "already_seen", true],
  ["access lost", 403, "unavailable", false],
  ["server", 500, "already_seen", false],
  ["network", 0, "", false],
] as const)("one-time viewer and thumbnail agree after a refusal (%s)", async (id, status, error, seen) => {
  const request = vi.fn();
  if (status) request.mockResolvedValue(Response.json({ error }, { status }));
  else request.mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", request);
  const photo = { id, by: "author", once: true, opened: false, seenBy: [] };
  const setPending = vi.fn();
  let view!: ReturnType<typeof Slide>;
  let label = "";
  function Viewer() {
    const consumed = useConsumed("me", id);
    label = usePhotoInfo(photo).state;
    view = Slide({
      frame: vi.fn(), slideId: id, pending: false, setPending, photo, consumed,
      post: { id, people: ["author"], type: "gym", date: "", createdAt: "", mine: false, photos: [photo], notes: [] },
      mark: key => markConsumed("me", key), onReveal: vi.fn(), close: vi.fn(), children: null,
    });
    return null;
  }
  act(() => root.render(<Viewer />));
  const media = view.props.children[0].props.children[0];
  const cover = media.props.children[0].props.children[0];
  await act(async () => { await cover.props.children[1].props.onClick(); });
  expect(request).toHaveBeenCalledTimes(1);
  expect(setPending).toHaveBeenLastCalledWith(false);
  expect(label).toBe(seen ? "Already viewed" : "View once");
  const html = renderToStaticMarkup(view);
  expect(html).toContain(label);
  expect(html.includes("Couldn’t open the photo.")).toBe(!seen);
  expect(html.includes("View once")).toBe(!seen);
});

it("keeps history type buttons mounted across a split, a refresh, a second edit and Back", async () => {
  const { stack } = historyStack();
  let groups = [{ id: "g", name: "Club", types: [{ id: "gym", name: null, shown: true, photo: null }], rows: [{ id: "w", date: "2026-01-02", type: "gym", photo: "old" }] }];
  let page!: ReturnType<typeof Past>;
  function History() {
    page = Past({ groups });
    return null;
  }
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof updatePast>>>();
  const saved = { id: "personal", key: "key" };
  vi.mocked(updatePast).mockReturnValueOnce(pending.promise).mockResolvedValue(saved);
  const section = () => page.props.children.props.children[0].props.children;
  const options = () => section()[2];
  act(() => root.render(<History />));
  act(() => page.props.children.at(-1).at(-1).props.children.props.onClick());
  const button = options()[1];
  act(() => button.props.onClick());
  expect(options()[1].props["aria-disabled"]).toBe(true);
  expect(stack).toHaveLength(2);
  expect(options()[1].props.disabled).toBeFalsy();
  act(() => options()[1].props.onClick());
  expect(updatePast).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve(saved));
  expect(options()[1].key).toBe(button.key);
  expect(options()[1].props["aria-pressed"]).toBe(true);
  expect(options()[1].props["aria-disabled"]).toBe(false);
  groups = [{ ...groups[0], rows: [{ ...groups[0].rows[0], id: "personal", type: "otro" }] }];
  act(() => root.render(<History />));
  expect(options()[1].props["aria-pressed"]).toBe(true);
  await act(async () => options()[0].props.onClick());
  expect(updatePast).toHaveBeenLastCalledWith({ group: "g", id: "personal", type: "gym" });
  expect(options()[0].props["aria-pressed"]).toBe(true);
  act(() => section()[0].props.back());
  expect(page.props.children.at(-1).at(-1).props.children.type).toBe("button");
});

it.each(["Back", "Volver"])("%s leaves a pending past workout save running without reopening it", async way => {
  const { history, stack } = historyStack();
  const groups = [{ id: "g", name: "Club", types: [], rows: [{ id: "w", date: "2026-01-02", type: "gym", photo: "old" }] }];
  let page!: ReturnType<typeof Past>;
  function History() {
    page = Past({ groups });
    return null;
  }
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof updatePast>>>();
  vi.mocked(updatePast).mockReturnValueOnce(pending.promise);
  const open = () => page.props.children.at(-1).at(-1).props.children.props.onClick();
  const section = () => page.props.children.props.children[0].props.children;
  act(() => root.render(<History />));
  act(open);
  act(() => section()[2][0].props.onClick());
  expect(section()[2][0].props["aria-disabled"]).toBe(true);
  act(() => way === "Back" ? history.back() : section()[0].props.back());
  expect(stack).toHaveLength(1);
  await act(async () => pending.resolve({ id: "personal", key: "key" }));
  expect(stack).toHaveLength(1);
  act(open);
  expect(section()[2][0].props["aria-pressed"]).toBe(true);
  act(() => history.back());
});

it.each([390, 899, 900, 1440])("Back restores the history row and exact list position at %ipx", async width => {
  const { stack, paint, history, resize } = historyStack(width);
  const workout = { id: "w", date: "2026-01-02", type: "gym", photo: "old" };
  let groups = [{ id: "g", name: "Club", types: [], rows: [{ ...workout, id: "previous" }, workout] }];
  const focus = vi.fn();
  const buttons = groups[0].rows.map(({ id }) => ({
    isConnected: true, dataset: { workout: "g:" + id }, focus: (options: FocusOptions) => focus(id, options),
  }));
  let page!: ReturnType<typeof Past>;
  Object.assign(doc, { querySelector: () => null });
  function History() {
    const wrapper = LeavePage({ children: null });
    wrapper.props.children[0].props.ref.current = {
      querySelector: () => ({ click: () => detail()[0].props.back() }),
    };
    page = Past({ groups });
    if (page.props.ref) page.props.ref.current = {
      querySelectorAll: () => buttons.filter(button => page.props.children.at(-1).some(
        (item: React.JSX.Element) => item.props.children?.props["data-workout"] === button.dataset.workout)),
    };
    return null;
  }
  const open = () => page.props.children.at(-1).at(-1).props.children.props.onClick();
  const detail = () => page.props.children.props.children[0].props.children;
  act(() => root.render(<History />));
  const first = page.props.children.at(-1)[1].props.children.props.onClick;
  const second = page.props.children.at(-1)[2].props.children.props.onClick;
  act(first);
  const entry = history.state;
  act(resize);
  act(second);
  expect(history.state).toBe(entry);
  expect(stack).toHaveLength(2);
  paint();
  expect.soft(window.scrollY).toBe(0);
  Object.assign(window, { scrollY: 125 });
  window.dispatchEvent(new Event("scroll"));
  act(() => detail()[3].props.onClick());
  act(() => history.back());
  paint();
  expect(detail()[0].props.title).toBe("Club");
  expect(focus).not.toHaveBeenCalled();
  act(() => history.back());
  expect(stack).toHaveLength(1);
  paint();
  expect.soft(window.scrollY).toBe(500);
  expect(focus).toHaveBeenLastCalledWith("w", { preventScroll: true });
  Object.assign(window, { scrollY: 348 });
  act(open);
  paint();
  expect.soft(window.scrollY).toBe(0);
  // A type change refreshes the route and can replace the current history state.
  stack[stack.length - 1] = null;
  await act(async () => detail()[0].props.back());
  expect(stack).toHaveLength(1);
  paint();
  expect.soft(window.scrollY).toBe(348);
  expect(focus).toHaveBeenCalledTimes(2);
  expect(page.props.children.at(-1).at(-1).props.children.type).toBe("button");

  act(open);
  act(() => { window.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" })); });
  paint();
  expect(focus).toHaveBeenCalledTimes(3);
  expect(focus).toHaveBeenLastCalledWith("w", { preventScroll: true });
  expect(window.scrollY).toBe(348);

  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  vi.mocked(updatePast).mockResolvedValueOnce({ key: "undo", id: undefined });
  act(open);
  act(() => detail()[3].props.onClick());
  await act(async () => page.props.children.at(-1).props.onClick());
  paint();
  expect(window.scrollY).toBe(348);
  expect(stack).toHaveLength(1);
  expect(focus).toHaveBeenLastCalledWith("previous", { preventScroll: true });
  await act(async () => page.props.children.at(-1).at(-1).props.undo());
  expect(updatePast).toHaveBeenLastCalledWith({ undo: "undo" });
  expect(page.props.children.at(-1).at(-1).props.children.type).toBe("button");
  expect(stack).toHaveLength(1);

  act(() => page.props.children.at(-1)[1].props.children.props.onClick());
  groups = [{ ...groups[0], rows: [workout] }];
  await act(async () => root.render(<History />));
  paint();
  expect(stack).toHaveLength(1);
  expect(window.scrollY).toBe(348);
  expect(focus).toHaveBeenCalledTimes(5);
  expect(focus).toHaveBeenLastCalledWith("w", { preventScroll: true });
});
