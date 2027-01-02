import { Confirmation } from "@/components/ui/confirmation";
import { useState } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FirstPhoto } from "./change-photo";
import { GroupMenu, ProfileGroups, ProfileSettings } from "./profile-groups";
import { LoginOptions, Recovery } from "./account-options";

import { LanguageProvider } from "../language";
import * as preferences from "./use-preferences";
import { Account, useProfileFeedback } from "./account";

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

it.each([["a", "My profile"], ["b", "Group profile"]])("offers the same-person switch only across multiple groups for %s", (person, title) => {
  const groups = ["g", "h"].map(id => ({ id, name: id, faces: [], count: 1 }));
  for (const count of [1, 2]) {
    const html = render(<ProfileGroups person={person} groups={groups.slice(0, count)} />);
    expect(html).toContain(title);
    expect(html.includes('aria-expanded="false"')).toBe(count > 1);
    expect(html.includes("lucide-chevron-down")).toBe(count > 1);
    expect(html.includes('href="/g/g/ajustes">Settings</a>')).toBe(person === "a");
    expect(html).not.toMatch(/lucide-pencil|#settings/);
  }
});

it("keeps the Back target and the unboxed profile switch aligned with option A", () => {
  const css = readFileSync(new URL("./profile.module.css", import.meta.url), "utf8");
  expect(css).toContain(".crumb > button { margin-left: -10px; width: 44px; height: 44px; }");
  expect(css).toMatch(/\.title > button \{[^}]*min-height: 44px;[^}]*background: transparent/);
  expect(css).toMatch(/\.title > button svg \{[^}]*color: var\(--secondary-text\)/);
  expect(css).toContain("@media (width >= 900px) { .title > a { display: none; } }");
});

it("distinguishes the new Google address step", () => {
  const html = render(<LoginOptions verify email="a@example.test" back={vi.fn()} />);
  expect(html).toContain("Verify new email");
  expect(html).toContain('name="new"');
});

it("puts the group name before 32px faces and a fixed right-aligned count", () => {
  const faces = [{ id: "b", name: "Ana", photo: null, joined: true }];
  const groups = [{ id: "g", name: "Team", faces, count: 12 }, { id: "h", name: "Club", faces, count: 3 }];
  const html = render(<GroupMenu person="a" title="My groups" groups={groups} close={vi.fn()} />);
  expect(html).toContain('data-align="start"');
  expect(html).toMatch(/aria-current="page"[^>]*href="\/g\/g\/personas\/a"/);
  expect(html).toContain('href="/g/h/personas/a"');
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toMatch(/<strong>Team<\/strong><span[^>]*data-size="32".*<\/span><b>12<\/b>/);
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.menu a > b\s*\{[^}]*flex: 0 0 30px; text-align: end/);
});

it("keeps a 44px undo slot between two 10px gaps and shares the name helper row", () => {
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.profileEdit \{[^}]*gap: 10px; margin: 24px 0 12px;/);
  for (const size of [64, 86]) {
    expect(css).toContain(`.profileEdit .portrait { min-width: ${size + 10 + 44}px; }`);
  }
  expect(css).toContain(".profileEdit .portrait > div { gap: 10px; }");
  expect(css).toContain(".nameHelp > * { grid-area: 1 / 1; }");
  const html = render(<ProfileSettings><Account page email="a@example.test" language={null} theme={null} /></ProfileSettings>);
  expect(html).toMatch(/aria-describedby="([^"]+)"[^>]*>.*<div[^>]*id="\1"><span aria-hidden="false">Your name and photo/);
});

it("replaces the sign-out explanation with the error above stationary buttons", () => {
  const props = { title: "Sign out?", helper: "Stay signed in here", cancelLabel: "Cancel",
    confirmLabel: "Sign out", onConfirm: vi.fn(), onCancel: vi.fn() };
  expect(render(<Confirmation {...props} />)).toContain(props.helper);
  const failed = render(<Confirmation {...props} error="Try again" />);
  expect(failed).not.toContain(props.helper);
  expect(failed).toMatch(/role="alert">Try again.*Cancel.*Sign out/);
  const css = readFileSync(new URL("../ui/confirmation.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.helper \{[^}]*min-height: 2lh;/);
  expect(css).toContain(".helper + .actions { margin-top: 16px; }");
});

it("shows the newest profile error and restores the helper after undo clears", () => {
  const seen: string[] = [];
  function Flow() {
    const [name, setName] = useState<string | false>("Missing name");
    const { message, onUndoFailure } = useProfileFeedback(name);
    const current = message || "helper";
    if (seen.at(-1) !== current) seen.push(current);
    if (seen.length === 1) onUndoFailure(true);
    else if (seen.length === 2 && name === "Missing name") {
      setName("Too long");
    } else if (seen.length === 3) {
      setName(false);
    } else if (seen.length === 4) onUndoFailure(false);
    return null;
  }
  render(<Flow />);
  expect(seen).toEqual(["Missing name", "Couldn’t undo.", "Too long", "Couldn’t undo.", "helper"]);
});

it("takes the background only from the sign-out button, never from a main button on the account pages", () => {
  const css = readFileSync(new URL("./account.module.css", import.meta.url), "utf8");
  const rules = css.match(/^[^{}\n]*form button \{[^}]*background: transparent[^}]*\}/gm) ?? [];
  expect(rules).toHaveLength(1);
  expect(rules[0]).toContain(".settings .page:not(.landing,.solo) ");
});

it.each([
  ["es", "No se guardó tu nombre."],
  ["en", "Your name wasn’t saved."],
] as const)("shows a refused name without connection advice or Retry in %s", (language, message) => {
  const original = preferences.usePreferences;
  const spy = vi.spyOn(preferences, "usePreferences").mockImplementation(() => ({ ...original(), failed: "refused" as const }));
  try {
    const html = render(<LanguageProvider language={language} theme={null}><ProfileSettings>
      <Account page email="a@example.test" language={null} theme={null} />
    </ProfileSettings></LanguageProvider>);
    expect(html).toContain(message);
    expect(html).not.toMatch(/Reintentar|Try again|Check your connection|Revisá la conexión/);
  } finally {
    spy.mockRestore();
  }
});
