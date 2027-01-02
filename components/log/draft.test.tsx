import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { clearDrafts } from "@/lib/client/drafts";
import type { Draft } from "@/lib/client/workouts";
import { Camera } from "../camera/screen";
import { Dashboard } from "../dashboard/screen";
import { Resume } from "./draft";
import { Editor } from "./editor";

const cleanup: (() => void)[] = [];
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useEffect(effect: () => void | (() => void)) {
    const stop = effect();
    if (stop) cleanup.push(stop);
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
vi.mock("../group/context", () => ({ useGroup: () => ({ id: "g", me: { id: "me" } }) }));
vi.mock("../news/use-news", () => ({ useNews: () => ({ news: [] }) }));
let capture: (draft: Draft) => void;
vi.mock("./photo", () => ({ useCapture: (ready: typeof capture) => {
  capture = ready;
  return {};
} }));

function unwatch() {
  cleanup.splice(0).forEach(stop => stop());
}

afterEach(() => {
  unwatch();
  clearDrafts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(["phone", "computer"])("%s expires waiting drafts but preserves an open editor until Back", device => {
  vi.useFakeTimers();
  const data = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    get length() { return data.size; },
    key: (index: number) => [...data.keys()][index],
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
  const draft = { id: "w", people: ["me"], once: true, type: "gym", photo: new Blob(["photo"]), note: "run" };
  let step = 0;
  let closed = false;
  function Flow() {
    unwatch();
    const screen = device === "phone" ? Camera({ posts: [] }) : null;
    const view = screen ? screen.type(screen.props) : Dashboard({ posts: [] });
    let editor: Parameters<typeof Editor>[0] | undefined;
    let waiting = false;
    function find(node: ReactNode) {
      Children.forEach(node, child => {
        if (!isValidElement<{ children?: ReactNode }>(child)) return;
        if (child.type === Editor) editor = child.props as Parameters<typeof Editor>[0];
        if (child.type === Resume) waiting = true;
        find(child.props.children);
      });
    }
    find(view);
    switch (++step) {
      case 1: capture(draft); break;
      case 2: editor!.onBack(draft); break;
      case 3:
        expect(waiting).toBe(true);
        vi.advanceTimersByTime(86400000);
        break;
      case 4:
        expect(waiting).toBe(false);
        expect(data.size).toBe(0);
        capture({ ...draft, id: "second" });
        break;
      case 5:
        expect(data.size).toBe(1);
        vi.advanceTimersByTime(86400000);
        expect(data.size).toBe(0);
        editor!.onDraft!({ ...editor!.initial!, note: "still writing" });
        break;
      case 6:
        expect(editor!.initial?.note).toBe("still writing");
        expect(editor!.initial?.photo).toBe(draft.photo);
        expect(data.size).toBe(0);
        editor!.onBack(editor!.initial!);
        break;
      default:
        closed = !editor && !waiting;
    }
    return null;
  }
  renderToStaticMarkup(<Flow/>);
  expect(closed).toBe(true);
});
