import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupHeader, PhoneHeader } from "../group/header";
import { LanguageProvider } from "../language";
import { Panel } from "./panel";

vi.mock("@/app/g/[group]/admin/actions", () => ({ enterGroup: vi.fn() }));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "one", name: "Gym", me: { id: "a" }, members: [{ id: "a", name: "Ana" }] }),
}));

test("the plain group name and desktop faces both open the people view", () => {
  const html = render(<GroupHeader />);
  expect(html.match(/href="\/g\/one\/admin\?view=people"/g)).toHaveLength(2);
  expect(html).toMatch(/<a [^>]*href="\/g\/one\/admin\?view=people"[^>]*><strong[^>]*>Gym<\/strong><\/a>/);
  expect(html).toContain('aria-label="People"');
});

test.each([["es", "Personas"], ["en", "People"]] as const)("menu links follow each group role in %s", (language, label) => {
  const menu = { creator: false, groups: [
    { id: "one", name: "Gym", admin: true, members: [] },
    { id: "two", name: "Run", admin: false, members: [] },
  ] };
  const html = render(<LanguageProvider language={language} theme={null}>
    <Panel menu={menu} close={vi.fn()} create={vi.fn()} />
  </LanguageProvider>);
  expect(html).toMatch(/href="\/g\/one\/admin"[^>]*><svg[^>]*lucide-pencil/);
  expect(html).toContain('aria-label="' + label + '"');
  expect(html).toMatch(/href="\/g\/two\/admin\?view=people"[^>]*><svg[^>]*lucide-users/);
});

test.each([false, true])("the phone header links the logo and name together, activity=%s", activity => {
  const html = render(<PhoneHeader activity={activity} />);
  expect(html).toMatch(/aria-label="Gym · Your groups"[^>]*href="\/\?groups=1"><svg width="28"[^>]*aria-hidden="true".*<b>Gym<\/b>.*lucide-chevron-down/);
  expect(html).not.toContain("Entrenos");
  expect(html).toContain(activity ? 'aria-label="Camera" href="/g/one"' : 'aria-label="Activity" href="/g/one/hoy"');
  expect(html).toContain('href="/g/one/galeria"');
  expect(html).toContain("lucide-bell");
});
