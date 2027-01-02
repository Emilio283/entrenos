import { afterEach, expect, it, vi } from "vitest";
import { boundsTransform, dragOffset, gesture, insideEdges, nextIndex, photoBox, tileFrame, play, returnPhoto } from "./movement";

afterEach(() => vi.unstubAllGlobals());

it("maps measured centers and dimensions in both directions and handles missing targets", () => {
  const stage = { left: 10, top: 50, width: 400, height: 600 };
  const tile = { left: 40, top: 80, width: 100, height: 120 };
  expect(boundsTransform(stage, tile)).toBe("translate(-120px, -210px) scale(0.25, 0.2)");
  expect(boundsTransform(tile, stage)).toBe("translate(120px, 210px) scale(4, 5)");
  expect(boundsTransform(stage, undefined)).toBeUndefined();
  expect(boundsTransform(stage, { ...tile, width: 0 })).toBeUndefined();
});

it("excludes side bars on desktop and vertical padding on the phone", () => {
  const image = { naturalWidth: 800, naturalHeight: 1000 };
  const desktop = { left: 480, top: 100, width: 480, height: 550 };
  const phone = { left: 0, top: 120, width: 390, height: 590 };
  expect(photoBox(desktop, image)).toEqual({ left: 500, top: 100, width: expect.closeTo(440, 6), height: 550 });
  expect(photoBox(phone, image)).toEqual({ left: 0, top: 171.25, width: 390, height: 487.5 });
  expect(photoBox(phone, { ...image, naturalWidth: 0 })).toBeUndefined();
  expect(photoBox({ ...desktop, height: 0 }, image)).toBeUndefined();
});

it("centers a uniform cover crop in the tile in either orientation", () => {
  const tile = { left: 50, top: 50, width: 100, height: 100 };
  const portrait = { left: 0, top: 0, width: 400, height: 800 };
  expect(tileFrame(portrait, tile)).toEqual({
    transform: "translate(-100px, -300px) scale(0.25, 0.25)", clipPath: "inset(25% 0% round 24px)",
  });
  expect(tileFrame({ ...portrait, width: 800, height: 400 }, tile)).toEqual({
    transform: "translate(-300px, -100px) scale(0.25, 0.25)", clipPath: "inset(0% 25% round 24px)",
  });
  expect(tileFrame(portrait)).toEqual({ opacity: 0 });
});

it("keeps both 24px edges for the browser and follows only the dominant axis", () => {
  expect([23, 24, 366, 367].map(x => insideEdges(x, 390))).toEqual([false, true, true, false]);
  expect(dragOffset(6, 2)).toBeUndefined();
  expect(dragOffset(-50, 32)).toBe("translateX(-50px)");
  expect(dragOffset(36, 60)).toBe("translateY(60px)");
  expect(dragOffset(10, -70)).toBe("translateY(0px)");
  expect(gesture(-46, 40, 300)).toBe(1);
  expect(gesture(46, -10, 300)).toBe(-1);
  expect(gesture(45, 8, 300)).toBe(0);
  expect(gesture(46, 65, 300)).toBe(0);
  expect(gesture(46, 66, 300)).toBe("close");
  expect(gesture(52, -80, 300)).toBe(0);
});

it("wraps a set in both directions and never advances a locked opening", () => {
  expect(nextIndex(0, -1, 3, false)).toBe(2);
  expect(nextIndex(2, 1, 3, false)).toBe(0);
  expect(nextIndex(0, 1, 3, true)).toBe(0);
  expect(nextIndex(0, 1, 1, false)).toBe(0);
  expect(nextIndex(0, -1, 1, false)).toBe(0);
});

it("never retains a private photo, a blob or a failed image for the return trip", () => {
  expect(returnPhoto(true, "/api/photos/once")).toBe(false);
  expect(returnPhoto(false, "blob:secret")).toBe(false);
  expect(returnPhoto(false, "")).toBe(false);
  expect(returnPhoto(false, "/api/photos/public")).toBe(true);
});

it("skips animation on reduced motion and unavailable Web Animations", () => {
  const animate = vi.fn();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  play({ animate }, [], "hinge");
  expect(animate).not.toHaveBeenCalled();
  expect(play({}, [], "adjust")).toBeUndefined();
});

it("reads timing from the shared base and cancels an interrupted motion", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (key: string) => key === "--surface" ? "240ms" : "ease-out" }));
  const cancel = vi.fn();
  const animate = vi.fn();
  play({ animate, getAnimations: () => [{ cancel }] }, [], "surface");
  expect(cancel).toHaveBeenCalledOnce();
  expect(animate).toHaveBeenCalledWith([], { duration: 240, easing: "ease-out" });
});

it("returns focus to the current cover without moving a revealed image into the page", async () => {
  const { openViewer } = await import("./transition");
  const rect = { top: 1, left: 1, width: 100, height: 100 };
  class Tile {
    dataset: { galleryPost: string };
    constructor(id: string) { this.dataset = { galleryPost: id }; }
    focus = vi.fn();
    closest = () => this;
    getBoundingClientRect = vi.fn(() => rect);
    querySelector = (selector: string) => selector === "[data-gallery-post]" ? this : null;
  }
  const first = new Tile("first");
  const current = new Tile("current");
  const append = vi.fn();
  vi.stubGlobal("HTMLElement", Tile);
  vi.stubGlobal("document", {
    activeElement: first, querySelectorAll: () => [first, current], querySelector: () => null, body: { append },
  });
  const media = {
    dataset: { post: "first", once: "false" }, getBoundingClientRect: () => rect,
    querySelector: () => ({ src: "/private" }),
  };
  const dialog = {
    style: {}, children: [media], showModal: vi.fn(), close: vi.fn(),
    querySelector: () => media, getBoundingClientRect: () => rect,
  };
  const close = openViewer(dialog as unknown as HTMLDialogElement);
  media.dataset = { post: "current", once: "true" };
  close();
  expect(dialog.close).toHaveBeenCalledOnce();
  expect(current.focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(first.focus).not.toHaveBeenCalled();
  expect(append).not.toHaveBeenCalled();
});

it("uses the pressed day tile even when the recent row repeats the same photo", async () => {
  const { thumbnail } = await import("./transition");
  const media = { dataset: { post: "shared", by: "a" } };
  const recent = { dataset: { storyPost: "shared", storyBy: "a" }, closest: () => null };
  const day = { ...recent, isConnected: true };
  const button = { querySelector: (selector: string) => selector === "[data-story-post]" ? day : null };
  const other = { ...recent, dataset: { ...recent.dataset, storyBy: "b" } };
  vi.stubGlobal("document", { querySelectorAll: () => [recent, day, other] });
  const pressed = button as unknown as Element;
  expect(thumbnail(media, pressed)).toBe(day);
  day.isConnected = false;
  expect(thumbnail(media, pressed)).toBe(recent);
  media.dataset.by = "b";
  expect(thumbnail(media, pressed)).toBe(other);
});

it("returns to the day list after advancing when recents in the same section repeat the next post", async () => {
  const { thumbnail } = await import("./transition");
  const dataset = { storyPost: "next", storyBy: "b" };
  const recent = { dataset, closest: () => null };
  const day = { dataset, closest: (selector: string) => selector === "article" ? {} : null };
  const section = { isConnected: true, querySelectorAll: () => [recent, day] };
  const first = {
    dataset: { storyPost: "first", storyBy: "a" }, isConnected: true,
    closest: (selector: string) => selector === "article" ? {} : section,
  };
  const button = { querySelector: (selector: string) => selector === "[data-story-post]" ? first : null };
  vi.stubGlobal("document", { querySelectorAll: () => [recent, day] });
  expect(thumbnail({ dataset: { post: "next", by: "b" } }, button as unknown as Element)).toBe(day);
});

it.each(["/tipos/gym.jpg", "/api/photos/another", "/api/photos/a"])(
  "only animates a thumbnail matching the requested photo (%s)", async src => {
    const { openViewer } = await import("./transition");
    const image = { getAttribute: () => src, getBoundingClientRect: vi.fn() };
    const tile = { dataset: { galleryPost: "post" }, querySelector: () => image };
    vi.stubGlobal("document", {
      activeElement: { querySelector: (selector: string) => selector === "[data-gallery-post]" ? tile : null },
      querySelectorAll: () => [tile], querySelector: () => null,
    });
    const media = { dataset: { post: "post", photo: "a" }, getBoundingClientRect: vi.fn() };
    const dialog = { querySelector: () => media, showModal: vi.fn() };
    openViewer(dialog as unknown as HTMLDialogElement);
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(image.getBoundingClientRect).toHaveBeenCalledTimes(src === "/api/photos/a" ? 1 : 0);
  },
);
