import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Account } from "./account";
import { GroupMenu, ProfileGroups, ProfileSettings } from "./profile-groups";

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
    <Account email="ari@example.test" theme={null} language={null} line="" muted={false} />
    <GroupMenu title="Groups" person="me" groups={groups} settings close={vi.fn()} />
  </ProfileSettings>);
  expect(html.includes('href="/g/club/ajustes"')).toBe(wide);
  expect(html.includes('href="/g/other/ajustes"')).toBe(wide);
  expect(html.includes('href="/g/other/personas/me#settings"')).toBe(!wide);
  expect(html.includes("lucide-pencil")).toBe(!wide);
});
