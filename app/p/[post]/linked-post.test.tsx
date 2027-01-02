import { act, useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { LinkedPost } from "./linked-post";

const { replace, viewer } = vi.hoisted(() => ({ replace: vi.fn(), viewer: { open: false, close: () => {} } }));
const router = { replace };
const group = { id: "g", me: { id: "me" } };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/group/context", () => ({ useGroup: () => group }));
vi.mock("@/components/day/screen", () => ({ Day: () => null }));
vi.mock("@/components/viewer/photo-viewer", () => ({
  PhotoViewer: function Viewer({ onClose }: { onClose: () => void }) {
    viewer.close = onClose;
    useLayoutEffect(() => {
      viewer.open = true;
      return () => { viewer.open = false; };
    }, []);
    return typeof document === "undefined" ? <article /> : null;
  },
}));

const post = { id: "p", mine: false, people: [] as string[], photos: [], notes: [], type: "gym", date: "", createdAt: "" };
afterEach(() => { vi.unstubAllGlobals(); replace.mockReset(); });

it("shows a shared post in the viewer", () => {
  expect(renderToStaticMarkup(<LinkedPost post={post} day={[post]} />)).toBe("<article></article>");
});

it.each([[[], 1], [["me"], 0]])("closes at once, so that Back cannot return to the photo: %j", async (people, moves) => {
  const doc = Object.assign(new EventTarget(), { documentElement: {} });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    document: doc, HTMLIFrameElement: class {}, setTimeout, clearTimeout, location: { search: "" },
  }));
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  act(() => root.render(<LinkedPost post={{ ...post, people }} day={[]} />));
  expect(viewer.open).toBe(true);
  await act(async () => {
    flushSync(viewer.close);
    expect(viewer.open).toBe(false);
    await new Promise(done => setTimeout(done, 5));
  });
  expect(replace.mock.calls).toEqual(moves ? [["/g/g/hoy"]] : []);
  act(() => root.unmount());
});
