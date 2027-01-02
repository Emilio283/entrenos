import { Children, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { Draft } from "@/lib/client/workouts";
import { Resume } from "@/components/log/draft";
import { Camera } from "./screen";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "g", me: { id: "me" } }) }));
let capture: (draft: Draft) => void;
vi.mock("@/components/log/photo", () => ({ Photo: () => null, useCapture: (ready: typeof capture) => {
  capture = ready;
  return {};
} }));

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

it.each(["save", "discard", "waiting"])("clears the draft before refreshing after %s", async action => {
  const draft = { id: "w", people: ["me"], once: false, type: "gym", photo: new Blob(), note: "run" };
  let step = 0;
  let dirty = false;
  vi.stubGlobal("document", { querySelector: () => dirty ? {} : null });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  function Flow() {
    const screen = Camera({ posts: [] });
    const page = screen.type(screen.props);
    const view = page.type === "main" ? page : Children.toArray(page.props.children)
      .find((child): child is React.ReactElement<{ children: React.ReactNode }> => isValidElement(child) && child.type === "main") ?? page;
    const row = Children.toArray(view.props.children).find(child =>
      isValidElement(child) && child.type === Resume);
    const editor = view.props.children?.props;
    dirty = !!row || !!editor?.onSaved;
    if (step++ === 0) {
      expect(dirty).toBe(false);
      capture(draft);
    } else if (step === 2) {
      if (action === "save") editor.onSaved({ id: draft.id }, draft.photo);
      else if (action === "discard") editor.onDeleted();
      else editor.onBack(draft);
    } else if (step === 3 && action === "waiting") {
      if (!isValidElement<{ discard: () => void }>(row)) throw new Error();
      expect(renderToStaticMarkup(row)).toContain('data-draft="me"');
      row.props.discard();
    } else expect(dirty).toBe(false);
    return null;
  }
  renderToStaticMarkup(<Flow/>);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
});
