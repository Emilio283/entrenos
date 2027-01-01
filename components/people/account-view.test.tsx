import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Options } from "./account-options";

vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", name: "Team", me: { id: "a", name: "Alex", photo: null } }),
}));

it("shows a separate labeled sign-out row after account switching in the settings menu", () => {
  const html = render(<Options account={vi.fn()} close={vi.fn()} remove={vi.fn()} />);
  expect(html).toMatch(/Switch account.*<form action="\/api\/auth\/logout" method="post">.*Sign out<\/button>/);
});

it("keeps preference controls at least 44px tall inside the settings rows", () => {
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.page \.row\s*\{[^}]*min-height: 62px/);
  expect(css).toMatch(/\.row select[^{]*\{[^}]*min-height: 44px/);
});
