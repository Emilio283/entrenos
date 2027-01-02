import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FirstPhoto } from "./change-photo";
import { GroupMenu, ProfileGroups, ProfileSettings } from "./profile-groups";
import { LoginOptions, Recovery } from "./account-options";

import { Account } from "./account";

vi.mock("./account-sessions", () => ({ signOutOthers: vi.fn() }));
vi.mock("./settings-groups", () => ({ settingsGroups: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", name: "Team", me: { id: "a", name: "Alex", photo: null } }),
}));

it("shows a separate labeled sign-out row after account switching in the settings menu", () => {
  const html = render(<ProfileSettings><Account page email="a@example.test" language={null} theme={null} /></ProfileSettings>);
  expect(html).toMatch(/Switch account.*Sign out other devices.*<form action="\/api\/auth\/logout" method="post">.*Sign out<\/button>/);
});

it("keeps preference controls at least 44px tall inside the settings rows", () => {
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.page \.row\s*\{[^}]*min-height: 62px/);
  expect(css).toMatch(/\.row select[^{]*\{[^}]*min-height: 44px/);
});

it("offers a cropped photo on first entry and recovery without a group", () => {
  const photo = render(<FirstPhoto person={{ id: "a", name: "Ana", photo: null }} />);
  expect(photo).toContain('name="photo"');
  expect(photo).toContain('aria-label="Change profile photo"');
  expect(render(<Recovery />)).toContain("access");
});

it("shows a group selector and a settings shortcut only for my own account", () => {
  const groups = ["g", "h"].map(id => ({ id, name: id, faces: [], count: 1 }));
  const header = (person: string) => render(<ProfileSettings>
    <ProfileGroups person={person} groups={groups} />
  </ProfileSettings>);
  const own = header("a");
  expect(own).toContain('aria-expanded="false"');
  expect(own).toMatch(/<button[^>]*type="button"[^>]*>Settings/);
  expect(own).not.toContain("#settings");
  expect(header("b")).not.toContain("Settings");
});

it("distinguishes the new Google address step", () => {
  const html = render(<LoginOptions verify email="a@example.test" back={vi.fn()} />);
  expect(html).toContain("Verify new email");
  expect(html).toContain('name="new"');
});

it("puts the group name before 32px faces and a fixed right-aligned count", () => {
  const faces = [{ id: "b", name: "Ana", photo: null, joined: true }];
  const groups = [{ id: "g", name: "Team", faces, count: 12 }];
  const html = render(<GroupMenu person="a" title="My groups" groups={groups} close={vi.fn()} />);
  expect(html).toMatch(/<strong>Team<\/strong><span[^>]*data-size="32".*<\/span><b>12<\/b>/);
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.menu a > b\s*\{[^}]*flex: 0 0 30px; text-align: end/);
});
