import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { BellProvider, useInvitations } from "./bell";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh }) }));

afterEach(() => vi.unstubAllGlobals());

it.each([[401, 1], [200, 0]])("opening the bell after %s refreshes the page %s times", async (status, times) => {
  refresh.mockClear();
  const answer = { unread: 0, groups: [], rows: [], invitations: [], entries: [], corrections: [], read: "" };
  const fetch = vi.fn(async () => status === 401 ? new Response(null, { status }) : Response.json(answer));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("document", { querySelector: () => null });
  let show = () => {};
  function Open() {
    show = useInvitations()!.show;
    return null;
  }
  renderToStaticMarkup(<LanguageProvider language="es" theme="dark">
    <BellProvider person="" today="2027-01-01" initial={[]}><Open /></BellProvider>
  </LanguageProvider>);
  show();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1 + times));
  await new Promise(done => setTimeout(done, 20));
  expect(fetch).toHaveBeenNthCalledWith(1, "/api/me/bell", { method: "POST" });
  expect(refresh).toHaveBeenCalledTimes(times);
});
