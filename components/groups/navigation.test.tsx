import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupHeader, PhoneHeader } from "../group/header";
import { LanguageProvider } from "../language";
import { groupPath, Panel } from "./panel";

vi.mock("@/app/g/[group]/admin/actions", () => ({ enterGroup: vi.fn() }));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "one", name: "Gym", me: { id: "a" }, members: [{ id: "a", name: "Ana" }] }),
}));

test.each([["es", "Personas"], ["en", "People"]] as const)("menu links follow each group role in %s", (language, label) => {
  const menu = { creation: "none" as const, groups: [
    { id: "one", name: "Gym", photo: null, admin: true, members: [] },
    { id: "two", name: "Run", photo: null, admin: false, members: [] },
  ] };
  const html = render(<LanguageProvider language={language} theme={null}>
    <Panel menu={menu} close={vi.fn()} />
  </LanguageProvider>);
  expect(html).toMatch(/href="\/g\/one\/admin"[^>]*><svg[^>]*lucide-pencil/);
  expect(html).toContain('aria-label="' + label + '"');
  expect(html).toMatch(/href="\/g\/two\/admin\?view=people"[^>]*><svg[^>]*lucide-users/);
});

test("an admin who is not a member yet stays outside the group's own pages", () => {
  expect(groupPath("g", true, "add")).toBe("/g/g/agregar");
  expect(groupPath("g", true, "edit", "a b")).toBe("/g/g/admin?edit=a+b");
  expect(groupPath("g", false, "add")).toBe("/?manage=g&add=1");
  expect(groupPath("g", false, "edit", "ana")).toBe("/?manage=g&edit=ana");
  expect(groupPath("g", false)).toBe("/?manage=g");
});

test.each([false, true])("the phone header links the logo and name together, activity=%s", activity => {
  const html = render(<PhoneHeader activity={activity} />);
  expect(html).toMatch(/aria-label="Gym · Your groups"[^>]*href="\/\?groups=1"><svg width="28"[^>]*aria-hidden="true".*<b>Gym<\/b>.*lucide-chevron-down/);
  expect(html).not.toContain("Entrenos");
  expect(html).toContain(activity ? 'aria-label="Camera" href="/g/one"' : 'aria-label="Activity" href="/g/one/hoy"');
  expect(html).toContain('href="/g/one/galeria"');
  expect(html).toContain("lucide-bell");
});

test("the gallery's header leads to the group's people on the phone", () => {
  expect(render(<GroupHeader />)).toMatch(/<a [^>]*href="\/g\/one\/admin\?view=people"[^>]*><strong[^>]*>Gym<\/strong><\/a>/);
});
