import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Account } from "./account";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

it("shows a separate sign-out row with a visible label below the email", () => {
  const html = render(<Account email="a@example.test" theme={null} />);
  expect(html).toMatch(/a@example.test<\/[^>]+>\s*<form action="\/api\/auth\/logout" method="post">/);
  expect(html).toContain("Sign out</button>");
});

it("keeps preference controls at least 44px tall inside 48px rows", () => {
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.account label[^{]*\{[^}]*min-height: 48px/);
  expect(css).toMatch(/\.account select[^{]*\{[^}]*min-height: 44px/);
});
