import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Bell, BellProvider, InvitationShortcut, InvitedHome } from "./bell";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));

const guest = { id: "one", group: "Rowers", by: "Ana Santos", deferred: false, count: 48 };
function render(invitations: typeof guest[], language: "es" | "en" = "es") {
  return renderToStaticMarkup(<LanguageProvider language={language} theme="dark">
    <BellProvider person="guest" today="2027-01-01" initial={invitations}>
      <InvitedHome fallback="ordinary"><Bell /><InvitationShortcut /></InvitedHome>
    </BellProvider>
  </LanguageProvider>);
}

it("shows a single notice with history instead of repeating it on the empty page", () => {
  const html = render([guest]);
  expect(html).toContain("Ana te invitó a");
  expect(html).toContain("Tus 48 entrenos siguen ahí.");
  expect(html).toContain("Ahora no");
  expect(html).toContain("Unirme");
  expect(html).not.toContain("Tenés una invitación");
  expect(render([{ ...guest, count: 0 }], "en")).not.toContain("workouts");
});

it("keeps deferred invitations in the bell and exposes the shortcut", () => {
  const html = render([{ ...guest, deferred: true }]);
  expect(html).toContain("Tenés una invitación");
  expect(html).not.toContain("Ahora no");
  expect(render([])).toContain("ordinary");
  expect(html).toContain("lucide-bell");
  expect(html).not.toContain("ordinary");
});

it("groups multiple invitations into one action", () => {
  const html = render([guest, { ...guest, id: "two", deferred: true }], "en");
  expect(html.match(/You have 2 invitations/g)).toHaveLength(1);
  expect(html).not.toContain("Not now");
});
