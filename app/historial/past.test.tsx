import { readFileSync } from "node:fs";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Past } from "./past";
import { useOverlayBack } from "@/components/ui/track-back";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("./actions", () => ({ updatePast: vi.fn() }));
vi.mock("@/components/ui/track-back", () => ({ useOverlayBack: vi.fn() }));

it("puts the whole photo beside the workout only from 900px", () => {
  const css = readFileSync("components/people/account.module.css", "utf8");
  const desktop = css.match(/@media \(min-width: 900px\) \{[\s\S]*?\n\}/)?.[0];
  expect(desktop).toMatch(/\.split \{[^}]*display: grid;[^}]*grid-template-columns: 1fr 1fr;[^}]*align-items: start;/);
  expect(desktop).toMatch(/\.split \.cover \{[^}]*max-height: calc\(100dvh - 104px\);[^}]*object-fit: contain;/);
  expect(css.replace(desktop!, "")).not.toContain(".split");
});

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
  vi.stubGlobal("window", { scrollY: 200, location: new URL("https://example.test/historial") });
  try {
    expect(renderToStaticMarkup(<Flow />)).toContain("Club");
  } finally {
    vi.unstubAllGlobals();
  }
  expect(step).toBe(4);
});
