import { Children, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { Camera } from "./screen";
import { Lens } from "./lens";
import { Editor } from "@/components/log/editor";
import { IconButton } from "@/components/ui/icon-button";
import type { Draft } from "@/lib/client/workouts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "g", me: { id: "me" } }) }));
let capture: (draft: Draft) => void;
vi.mock("@/components/log/photo", () => ({ Photo: () => null, useCapture: (ready: typeof capture) => {
  capture = ready;
  return {};
} }));

test("Back and discard keep the front camera until saving resets the visit", () => {
  const draft = { id: "w", people: ["me"], type: "gym", once: false, photo: new Blob() };
  const post = { ...draft, photos: [], notes: [], mine: true, date: "", createdAt: "" };
  let step = 0;
  function Flow() {
    const screen = Camera({ posts: [post] });
    const page = screen.type(screen.props);
    const view = page.type === "main" ? page : Children.toArray(page.props.children)
      .find((child): child is React.ReactElement<{ children: React.ReactNode }> => isValidElement(child) && child.type === "main") ?? page;
    const children = Children.toArray(view.props.children);
    const lens = children.find(child => isValidElement(child) && child.type === Lens);
    const props = isValidElement<Parameters<typeof Lens>[0]>(lens) ? lens.props : undefined;
    switch (step++) {
      case 0:
        expect(props?.side.current).toBe("environment");
        props!.side.current = "user";
        capture(draft);
        break;
      case 1:
        expect(view.props.children.type).toBe(Editor);
        expect(view.props.children.props.page).toBe(true);
        view.props.children.props.onBack(draft);
        break;
      case 2: {
        expect(props?.side.current).toBe("user");
        const banner = children.find(child => isValidElement(child) && child.type === "div");
        if (!isValidElement<{ children: React.ReactNode }>(banner)) throw new Error();
        const discard = Children.toArray(banner.props.children).find(child => isValidElement(child) && child.type === IconButton);
        if (!isValidElement<{ onClick: () => void }>(discard)) throw new Error();
        discard.props.onClick();
        break;
      }
      case 3:
        expect(props?.side.current).toBe("user");
        capture(draft);
        break;
      case 4:
        view.props.children.props.onSaved(post, draft.photo);
        break;
      case 5:
        page.props.children[0].props.onAnimationEnd({});
        break;
      default:
        expect(props?.side.current).toBe("environment");
    }
    return null;
  }
  renderToStaticMarkup(<Flow/>);
  expect(step).toBe(7);
});
