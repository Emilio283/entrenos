import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Entry } from "@/components/entry/entry";
import Privacy from "./page";

const { headers } = vi.hoisted(() => ({ headers: vi.fn() }));
vi.mock("next/headers", () => ({ headers, cookies: async () => new Map() }));

it.each([
  ["es-AR, en;q=0.8", "es", "Privacidad", "escribile a quien administra tu grupo"],
  ["en-US", "en", "Privacy", "contact your group admin"],
])("opens the public privacy page from signed-out entry for %s", async (browser, language, title, contact) => {
  headers.mockResolvedValue(new Headers({ "accept-language": browser }));
  const entry = renderToStaticMarkup(await Entry({ denied: false, choose: false, error: false, path: "/" }));
  expect(entry).toContain('href="/privacidad">' + title + '</a>');
  const page = renderToStaticMarkup(await Privacy());
  expect(page).toContain('lang="' + language + '"');
  expect(page).toContain("<h1>" + title + "</h1>");
  expect(page).toContain(contact);
});
