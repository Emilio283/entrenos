import { act, Children, isValidElement, useLayoutEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ImagePage, MissingImages } from "./image-retry";
import { WorkoutImage } from "./post/workout-image";
import { LanguageProvider } from "./language";
import { usePicture } from "./viewer/use-picture";

vi.mock("./group/context", () => ({ useGroup: () => ({ members: [] }) }));
vi.mock("./group/types", () => ({ useTypes: () => ({ nameOf: () => "Gym" }) }));

let root: ReturnType<typeof createRoot>;
let doc: EventTarget & { hidden: boolean };
const photo = "/api/photos/a";
const type = "/gym.jpg";
const status = vi.fn<(url: string) => number>();

beforeEach(() => {
  doc = Object.assign(new EventTarget(), { hidden: false });
  const browser = Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} });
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
