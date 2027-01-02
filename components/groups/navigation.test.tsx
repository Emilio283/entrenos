import { readFileSync } from "node:fs";
import { HeaderVariants } from "../group/phone-only";
import { PeopleLink } from "../group/people-link";
import { PhoneHeader as NewGroupHeader } from "./home-header";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupHeader, PhoneHeader } from "../group/header";
import { LanguageProvider } from "../language";
import { groupPath, Panel } from "./panel";

vi.mock("@/app/g/[group]/admin/actions", () => ({ enterGroup: vi.fn() }));
const group = { id: "one", name: "Gym", canSwitch: false, me: { id: "a" }, members: [{ id: "a", name: "Ana" }] };
vi.mock("../group/context", () => ({
  useGroup: () => group,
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

test("the first gallery paint includes both header choices and the new group page includes its phone bar", () => {
  const html = render(<HeaderVariants phone={<GroupHeader />} wide={<PeopleLink />} />);
  expect(html).toContain("<strong");
  expect(html).toContain("<h1");
  const viewer = { name: "Ana", email: "ana@example.test", photo: null, language: null, theme: null, past: false, change: "/" };
  expect(render(<NewGroupHeader viewer={viewer} />)).toContain("<header");
});

test("CSS removes the inactive header from layout and the accessibility tree before hydration", () => {
  const day = readFileSync(new URL("../day/day.module.css", import.meta.url), "utf8");
  const gallery = readFileSync(new URL("../gallery/gallery.module.css", import.meta.url), "utf8");
  const home = readFileSync(new URL("./home.module.css", import.meta.url), "utf8");
  expect(day).toMatch(/@media \(width < 900px\)\s*\{\s*\.screen > \.top \{ display: none;/);
  expect(day).toMatch(/@media \(min-width: 900px\)\s*\{\s*\.screen > header \{ display: none;/);
  expect(gallery).toMatch(/@media \(width < 900px\)\s*\{\s*\.top > a \{ display: none;/);
  expect(gallery).toMatch(/@media \(width >= 900px\)\s*\{\s*\.top > header \{ display: none;/);
  expect(home).toMatch(/@media \(width >= 900px\)\s*\{\s*\.home > header.phone \{ display: none;/);
});

test("the gallery shows the switch from the first frame, and only to people who can use it", () => {
  expect(render(<GroupHeader />)).not.toMatch(/Switch groups|lucide-chevron-down/);
  group.canSwitch = true;
  try {
    expect(render(<GroupHeader />)).toContain('aria-label="Switch groups"');
  } finally {
    group.canSwitch = false;
  }
});
