import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { act, createElement } from "react";
import { Avatar } from "@/components/avatar";

it("loads private portraits directly while optimizing public portraits", () => {
  const avatar = (photo: string) => renderToStaticMarkup(createElement(Avatar, {
    person: { name: "Kai", photo }, size: 40,
  }));
  expect(avatar("/api/people/photos/one")).toContain('src="/api/people/photos/one"');
  expect(avatar("/fotos/test.jpg")).toContain("/_next/image");
});

it("shows initials for a failed portrait and retries the same URL on reconnect", () => {
  const doc = new EventTarget();
  const browser = Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", browser);
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  const person = { name: "Kai Luna", photo: "/api/people/photos/one" };
  let view: ReturnType<typeof Avatar>;
  function Portrait() {
    view = Avatar({ person, size: 40 });
    return null;
  }
  try {
    act(() => root.render(createElement(Portrait)));
    for (let attempt = 0; attempt < 2; attempt++) {
      act(() => view.props.onError());
      expect(renderToStaticMarkup(view!)).toContain(">KL</text>");
      act(() => { browser.dispatchEvent(new Event("online")); });
      expect(view!.props.src).toBe(person.photo);
    }
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
