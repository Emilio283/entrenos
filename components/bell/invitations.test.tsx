import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Bell, BellProvider, invitationError, invitationStatus, InvitationShortcut, LinkedInvitation } from "./bell";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));

const guest = { id: "one", group: "Rowers", by: "Ana Santos", deferred: false, count: 48 };
function render(invitations: typeof guest[], language: "es" | "en" = "es") {
  return renderToStaticMarkup(<LanguageProvider language={language} theme="dark">
    <BellProvider person="guest" today="2027-01-01" initial={invitations}>
      <Bell /><InvitationShortcut />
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

it("anchors the sidebar badge to the icon before the label", () => {
  const html = renderToStaticMarkup(<BellProvider person="guest" today="2027-01-01" initial={[guest]}>
    <Bell label />
  </BellProvider>);
  expect(html).toMatch(/lucide-bell.*<\/svg><span[^>]*><\/span><\/span><span data-label/);
});

it("keeps deferred invitations in the bell and exposes the shortcut", () => {
  const html = render([{ ...guest, deferred: true }]);
  expect(html).toContain("Tenés una invitación");
  expect(html).not.toContain("Ahora no");
  expect(render([])).toContain("lucide-bell");
  expect(render([])).not.toContain("Tenés una invitación");
  expect(html).toContain("lucide-bell");
});

it("a group link offers to join the matching deferred invitation without joining automatically", () => {
  const items = [guest, { ...guest, id: "two", group: "Other" }].map(i => ({ ...i, deferred: true }));
  const renderLink = (id: string) => renderToStaticMarkup(<LanguageProvider language="es" theme="dark">
    <BellProvider person="guest" today="2027-01-01" initial={items}>
      <Bell /><LinkedInvitation id={id} />
    </BellProvider>
  </LanguageProvider>);
  const html = renderLink("one");
  expect(html).toContain("Rowers");
  expect(html).not.toContain("Other");
  expect(html).toContain("Unirme");
  expect(html).toContain("Ahora no");
  expect(html).toContain("lucide-bell");
  expect(renderLink("withdrawn")).not.toContain("Unirme");
});

it("keeps the accepted invitation disabled until navigation leaves the group link", () => {
  const other = { ...guest, id: "two" };
  const items = [{ ...guest, deferred: true }, other];
  const accepted = { id: guest.id, from: "/" };
  expect(invitationStatus(items, accepted, "/")).toEqual({ items, busy: true });
  expect(invitationStatus(items, accepted, "/g/rowers")).toEqual({ items: [other], busy: false });
});

it("a withdrawn invitation explains the failed join without marking the next invitation as failed", () => {
  const withdrawn = { ids: [], inactive: true };
  expect(invitationError(withdrawn, [])).toBe("inactive");
  expect(invitationError(withdrawn, [{ ...guest, id: "new" }])).toBeUndefined();
  const retry = { ids: [guest.id], inactive: false };
  expect(invitationError(retry, [guest])).toBe("failed");
  expect(invitationError(retry, [{ ...guest, id: "new" }])).toBeUndefined();
});

it("groups multiple invitations into one action", () => {
  const html = render([guest, { ...guest, id: "two", deferred: true }], "en");
  expect(html.match(/You have 2 invitations/g)).toHaveLength(1);
  expect(html).not.toContain("Not now");
});
