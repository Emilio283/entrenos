import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Past } from "./past";
import { useOverlayBack } from "@/components/ui/track-back";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("./actions", () => ({ updatePast: vi.fn() }));
vi.mock("@/components/ui/track-back", () => ({ useOverlayBack: vi.fn() }));

it("Back cancels a history deletion and leaves the workout selected", () => {
  const groups = [{ id: "g", name: "Club", types: [], rows: [{ id: "w", date: "2026-01-02", type: "gym", photo: undefined }] }];
  let step = 0;
  function Flow() {
    const page = Past({ groups });
    const buttons: (() => void)[] = [];
    function collect(children: ReactNode) {
      Children.forEach(children, child => {
        if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(child)) return;
        if (child.props.onClick) buttons.push(child.props.onClick);
        collect(child.props.children);
      });
    }
    collect(page);
    if (step < 2) buttons.at(-1)!();
    else if (step === 2) {
      const [back, active] = vi.mocked(useOverlayBack).mock.lastCall!;
      expect(active).toBe(true);
      back();
    } else expect(vi.mocked(useOverlayBack).mock.lastCall?.[1]).toBe(false);
    step++;
    return page;
  }
  expect(renderToStaticMarkup(<Flow />)).toContain("Club");
  expect(step).toBe(4);
});
