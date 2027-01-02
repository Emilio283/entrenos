import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Account } from "./account";
import { ProfileGroups, ProfileSettings } from "./profile-groups";
import { ForYou } from "../groups/for-you";

const desktop = vi.hoisted(() => vi.fn());
vi.mock("../group/phone-only", () => ({ useDesktop: desktop }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "club", name: "Club", me: { id: "me", name: "Ari", photo: null } }),
}));

it.each([true, false])("uses the correct profile and group settings destinations on desktop=%s", wide => {
  desktop.mockReturnValue(wide);
  const groups = [{ id: "other", name: "Other", count: 0, faces: [] }];
  const html = render(<ProfileSettings>
    <ProfileGroups person="me" groups={groups} />
    <Account email="ari@example.test" theme={null} language={null} />
  </ProfileSettings>);
  expect(html.match(/href="\/g\/club\/ajustes"/g)).toHaveLength(wide ? 2 : 1);
  expect(html).not.toContain("#settings");
  expect(html).not.toContain("lucide-pencil");
});

it("keeps personal preferences separate from group preferences", () => {
  const settings = render(<ProfileSettings>
    <Account page email="ari@example.test" theme={null} language={null} />
  </ProfileSettings>);
  expect(settings).toContain("ari@example.test");
  expect(settings).not.toMatch(/Club|WhatsApp|My groups|Notifications on/);
  const group = render(<ForYou id="club" line="Keep going" muted />);
  expect(group).toContain("For you");
  expect(group).toContain('role="switch" aria-checked="false"');
  expect(group).toContain("Keep going");
  expect(group).not.toContain("ari@example.test");
});
