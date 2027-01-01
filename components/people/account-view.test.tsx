import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FirstPhoto } from "./change-photo";
import { ProfileGroups, ProfileSettings } from "./profile-groups";
import { LoginOptions, Recovery, Options } from "./account-options";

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
  expect(own).toContain('<button type="button">Settings');
  expect(own).not.toContain("#settings");
  expect(header("b")).not.toContain("Settings");
});

it("distinguishes the new Google address step", () => {
  const html = render(<LoginOptions verify email="a@example.test" back={vi.fn()} />);
  expect(html).toContain("Verify new email");
  expect(html).toContain('name="new"');
});
