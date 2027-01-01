import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LinkedPost } from "./linked-post";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "g" }) }));
vi.mock("@/components/ui/undo", () => ({
  UndoProvider: ({ children }: React.PropsWithChildren) => <section>{children}</section>,
}));
vi.mock("@/components/viewer/photo-viewer", () => ({ PhotoViewer: () => <article /> }));

it("makes undo available inside a shared post viewer", () => {
  const post = { id: "p", mine: false, people: [], photos: [], notes: [], type: "gym", date: "", createdAt: "" };
  expect(renderToStaticMarkup(<LinkedPost post={post} />)).toBe("<section><article></article></section>");
});
