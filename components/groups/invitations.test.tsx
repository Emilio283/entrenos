import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ConfirmProfile } from "../entry/confirm";
import { Entry } from "../entry/entry";
import { Invitation } from "./invitation";
import { Admin } from "./admin";
import { emailDraft } from "./share-invitation";
import { additions } from "./editor";

vi.mock("@/lib/preferences", () => ({ preferences: async () => ({ language: "es" }) }));
vi.mock("@/lib/login", () => ({ localAccounts: () => [] }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({}));
vi.mock("./type-list", () => ({ TypeList: () => null }));

test("only a new account gets a collapsed sharing control", () => {
  const people = ["owner", "fresh", "known"].map(id => ({
    id, name: id, email: id + "@example.test", joined: id !== "fresh", photo: null,
    self: id === "owner", admin: id === "owner", invitation: id === "owner" ? undefined : id,
  }));
  const html = renderToStaticMarkup(<Admin id="one" name="Training" people={people} names={[]} types={[]} />);
  expect(html.match(/aria-label="Share invitation"/g)).toHaveLength(1);
  expect(html.match(/aria-label="Copy link"/g)).toHaveLength(1);
  expect(html).toContain("Invitation pending");
  expect(html).toContain("Hasn’t signed in");
  expect(html).toContain("WhatsApp");
});

test("mail opens an addressed draft with encoded subject and body", () => {
  const draft = new URL(emailDraft("a+b@example.test", "Team & friends", "Join https://example.test/?invite=one"));
  expect(decodeURIComponent(draft.pathname)).toBe("a+b@example.test");
  expect(draft.searchParams.get("subject")).toBe("Team & friends");
  expect(draft.searchParams.get("body")).toBe("Join https://example.test/?invite=one");
});

test("mixed pasted emails report existing members and add each new address once", () => {
  expect(additions("A@example.test; B@example.test b@example.test", ["a@example.test"]))
    .toEqual({ fresh: ["b@example.test"], duplicates: ["a@example.test"] });
});

test("sign-in carries only the explicit link and handles revoked invitations", async () => {
  const props = { title: "Remeros", invite: "unique", signedIn: false, wrong: false, error: false };
  const page = await Invitation(props);
  const html = renderToStaticMarkup(await Entry(page.props));
  expect(html).toContain("Remeros");
  expect(html).toContain("/api/auth/google?returnTo=%2F&amp;invite=unique");
  const revoked = await Invitation({ ...props, title: undefined, inactive: true });
  const inactive = renderToStaticMarkup(await Entry(revoked.props));
  expect(inactive).toContain("Esta invitación ya no está activa");
  expect(inactive).not.toContain("invite=unique");
});

test("a new profile has a name and optional photo without a group or invitation field", () => {
  const html = renderToStaticMarkup(<ConfirmProfile id="guest" email="guest@example.test"
    initial="Guest" picture={null} path="/" />);
  expect(html).toContain('action="/api/me/confirm"');
  expect(html).toContain('name="name"');
  expect(html).toContain('type="file"');
  expect(html).not.toContain('name="invite"');
});
