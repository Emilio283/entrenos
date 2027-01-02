import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LinkedPost } from "./linked-post";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "g" }) }));
vi.mock("@/components/viewer/photo-viewer", () => ({ PhotoViewer: () => <article /> }));

it("shows a shared post in the viewer", () => {
  const post = { id: "p", mine: false, people: [], photos: [], notes: [], type: "gym", date: "", createdAt: "" };
  expect(renderToStaticMarkup(<LinkedPost post={post} day={[post]} />)).toBe("<article></article>");
});
