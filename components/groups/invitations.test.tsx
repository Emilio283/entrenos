import { LanguageProvider } from "../language";
import { readFileSync } from "node:fs";
import { Children, isValidElement, type ReactNode, type ComponentProps } from "react";
import { changeMember } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ConfirmProfile } from "../entry/confirm";
import { Entry } from "../entry/entry";
import { Invitation } from "./invitation";
import { Confirm } from "./decision";
import { ForYou } from "./for-you";
import { Admin } from "./admin";
import { emailDraft, sharePath } from "./share-invitation";
import { Editor } from "./editor";
import { SheetSlot } from "../ui/sheet";

vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useTransition: () => [false, (work: () => void) => work()],
}));
const account = vi.hoisted(() => vi.fn());
vi.mock("@/lib/access", () => ({ currentAccount: account }));
vi.mock("@/lib/preferences", () => ({ preferences: async () => ({ language: "es" }) }));
vi.mock("@/lib/login", () => ({ localAccounts: () => [] }));
const { back, changeRole } = vi.hoisted(() => ({ back: vi.fn(), changeRole: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), back }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({ undoGroup: vi.fn(), changeRole }));
vi.mock("./type-list", () => ({ TypeList: () => null }));

test.each([true, false])("personal group preferences precede people for admin=%s", admin => {
  const me = { id: "me", name: "Ari", email: "ari@example.test", joined: true, photo: null, self: true, admin };
  const html = renderToStaticMarkup(<Admin id="g" name="Club" people={[me]} names={[]}
    types={admin ? [] : undefined} line="Morning swim" />);
  expect(html).toMatch(/For you.*role="switch" aria-checked="true".*Morning swim.*People.*Leave group/);
  expect(html.match(/role="switch"/g)).toHaveLength(1);
  expect(html.includes("Delete group")).toBe(admin);
  expect(html).not.toContain("lucide-link");
});

test("every pending invitation looks the same, with or without an account", () => {
  const people = ["owner", "fresh", "known"].map(id => ({
    id, name: id, email: id + "@example.test", joined: id === "owner", photo: null,
    self: id === "owner", admin: id === "owner", invitation: id === "owner" ? undefined : id,
  }));
  const html = renderToStaticMarkup(<Admin id="one" name="Training" people={people} names={[]} types={[]} />);
  expect(html.match(/aria-label="Share invitation"/g)).toHaveLength(2);
  expect(html.match(/Invitation pending/g)).toHaveLength(2);
  expect(html).not.toContain("Hasn’t signed in");
  expect(html).toContain("WhatsApp");
});

test("a long pending address yields space to Share without wrapping or moving the menu", () => {
  const email = "very.long.".repeat(6) + "name@example.test";
  const person = { id: "a", name: "Ana", invitation: "i", email, joined: false, photo: null, self: false, admin: false };
  const html = renderToStaticMarkup(<Admin id="g" name="Club" people={[person]} names={[]} types={[]} />);
  expect(html).toContain(`<span title="${email}">${email}<small>`);
  const lines = readFileSync("components/groups/people-block.module.css", "utf8");
  expect(lines).toMatch(/\.line > span \{[^}]*min-width: 0;/);
  expect(lines).toMatch(/\.line > span, \.line > span small \{ overflow: hidden; white-space: nowrap; text-overflow: ellipsis/);
  expect(html).toMatch(/data-open="false".*inert="".*WhatsApp.*lucide-mail.*Copy link.*Share invitation.*aria-haspopup="menu"/);
  const css = readFileSync("components/groups/groups.module.css", "utf8");
  expect(css).toMatch(/\.person strong, \.person small,[^{]+\{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis/);
  expect(css).toMatch(/\.identity \{[^}]*flex: 1;[^}]*min-width: 0;/);
  expect(css).not.toMatch(/\.person[^{]*\{[^}]*flex-wrap: wrap/);
  expect(css).not.toMatch(/\.rail\[data-open=true\][^{]*\.identity/);
  expect(css).toMatch(/\.person \{[^}]*min-height: 61px/);
  expect(css).toMatch(/\.rail button \{[^}]*align-items: center;[^}]*justify-content: center/);
  expect(css).not.toMatch(/\.rail button > svg\s*\{[^}]*translate:/);
  expect(css).toMatch(/\.rail \{[^}]*height: 44px/);
  expect(css).toMatch(/\.rail\[data-open=true\] > div \{ width: 132px/);
});

test("only open invitation sharing below 360px hides the leading envelope and status", () => {
  const css = readFileSync("components/groups/people-block.module.css", "utf8");
  expect(css).toMatch(/\.line \{[^}]*align-items: center;[^}]*min-height: 62px;/);
  const narrow = css.split("@media (width < 360px) {")[1].split("@media")[0];
  expect(narrow).toContain(".line:has(> [role=group][data-open=true]) > svg,");
  expect(narrow).toContain(".line:has(> [role=group][data-open=true]) > span small { display: none; }");
});

test("legacy members get the group link only once an email is assigned", () => {
  const member = { id: "ana", name: "Ana", joined: false, photo: null, self: false, admin: false };
  const render = (email: string | null) => renderToStaticMarkup(
    <Admin id="home" name="Home" people={[{ ...member, email }]} names={[]} types={[]} />);
  expect(render(null)).not.toContain("Share invitation");
  expect(render(null)).toContain("Add email");
  expect(render("ana@example.test")).not.toContain("Add email");
  expect(render("ana@example.test")).toContain("Share invitation");
  expect(render("ana@example.test")).toContain("<strong>Ana</strong><small>ana@example.test</small>");
  expect(sharePath("home")).toBe("/?group=home");
  expect(sharePath("home", "token")).toBe("/?invite=token");
});

type Control = {
  run?: () => void;
  children?: ReactNode; onClick?: () => void;
  href?: string; onNavigate?: (event: { preventDefault: () => void }) => void; value?: string;
  onChange?: (event: { target: { value: string } }) => void;
  onSubmit?: (event: { preventDefault: () => void }) => Promise<void>;
};

function controls(node: ReactNode): Control[] {
  return Children.toArray(node).flatMap(child =>
    isValidElement<Control>(child) ? [child.props, ...controls(child.props.children)] : []);
}

test.each(["/g/g/hoy?date=2027-01-01", "/g/g/galeria?month=2026-12", null])(
  "group back uses the previous page %s or falls back to the camera", previous => {
    const me = { id: "me", name: "Ari", email: "ari@example.test", joined: true, photo: null, self: true, admin: false };
    const preventDefault = vi.fn();
    const origin = "https://example.test";
    back.mockClear();
    function Page() {
      const page = Admin({ id: "g", name: "Club", people: [me], names: [] });
      const link = controls(page).find(c => c.onNavigate)!;
      expect(link.href).toBe("/g/g");
      link.onNavigate!({ preventDefault });
      return null;
    }
    vi.stubGlobal("window", { location: { origin }, navigation: previous ? {
      currentEntry: { index: 1 }, entries: () => [{ url: origin + previous }, {}],
    } : undefined });
    try {
      renderToStaticMarkup(<Page />);
      expect(back).toHaveBeenCalledTimes(previous ? 1 : 0);
      expect(preventDefault).toHaveBeenCalledTimes(previous ? 1 : 0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

test.each(["Add email", "Add people"])("%s edits the original member without creating a second person", async entry => {
  const ana = { id: "ana", name: "Ana", joined: false, email: null, photo: null, self: false, admin: false, count: 48 };
  const address = "ana@example.test";
  const admin = "owner@example.test";
  let state: State = {
    people: [ana, { ...ana, id: "owner", email: admin }].map(p => ({ ...p, messages: {}, language: null, theme: null })),
    groups: [{ id: "home", name: "Home", admins: ["owner"], people: [ana, { id: "owner", name: "Owner" }], types: [] }],
    workouts: [],
  };
  const submit = vi.fn(async (url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    state = changeMember(state, state.groups[0], admin, body, "extra", url.split("/").at(-1));
    return Response.json({ share: "ana" });
  });
  vi.stubGlobal("fetch", submit);
  let form: Control | undefined;
  function Page() {
    const page = Admin({ edit: entry === "Add people" ? "ana" : undefined, id: "home", name: "Home", people: [ana], names: [], types: [] });
    const slot = Children.toArray(page.props.children).find(child => isValidElement(child) && child.type === SheetSlot);
    const editor = isValidElement<Control>(slot) && slot.props.children;
    const props = isValidElement<ComponentProps<typeof Editor>>(editor) ? editor.props : undefined;
    const fields = controls(Editor(props ?? { group: "home", close: vi.fn() }));
    if (!props) {
      controls(page).find(c => c.onClick && Children.toArray(c.children).includes(entry))!.onClick!();
    } else {
      const input = fields.find(field => field.value !== undefined)!;
      if (!input.value) input.onChange!({ target: { value: address } });
      form = fields.find(field => field.onSubmit);
    }
    return null;
  }
  try {
    renderToStaticMarkup(<Page />);
    await form!.onSubmit!({ preventDefault: vi.fn() });
    expect(submit).toHaveBeenCalledWith("/api/groups/home/people/ana", expect.objectContaining({ method: "PATCH" }));
    expect(state.people.map(p => p.id)).toEqual(["ana", "owner"]);
    expect(state.people[0].email).toBe(address);
    expect(state.groups[0].people).toHaveLength(2);
    expect(state.groups[0].invitations).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("the withdrawal confirmation says the same with or without an account", () => {
  function render(joined: boolean) {
    const person = { id: "b", invitation: "i", email: "b@example.test", name: "Bea", photo: null, joined, admin: false, self: false };
    return renderToStaticMarkup(<Confirm decision={{ action: "remove", person }} people={[person]}
      name="Home" busy={false} error="" close={vi.fn()} run={vi.fn()} />);
  }
  expect(render(true)).toBe(render(false));
  expect(render(true)).toContain("through the link");
});

test("mail opens an addressed draft with encoded subject and body", () => {
  const draft = new URL(emailDraft("a+b@example.test", "Team & friends", "Join https://example.test/?invite=one"));
  expect(decodeURIComponent(draft.pathname)).toBe("a+b@example.test");
  expect(draft.searchParams.get("subject")).toBe("Team & friends");
  expect(draft.searchParams.get("body")).toBe("Join https://example.test/?invite=one");
});

test.each([false, true])("a group address reveals no group or invitation history after retry=%s", async wrong => {
  const group = { id: "g", name: "Remeros", people: [], invitations: [] };
  async function visit(groups: unknown[]) {
    account.mockResolvedValueOnce({ state: { groups }, person: { id: "me" } });
    const page = await Invitation({ group: "g", signedIn: true, wrong, error: false });
    return renderToStaticMarkup(await Entry(page.props));
  }
  const declined = await visit([group]);
  expect(declined).toContain("No hay una invitación activa para esta cuenta.");
  expect(declined).not.toContain(group.name);
  expect(await visit([])).toBe(declined);
  expect(await visit([{ ...group, invitations: [{ person: "other" }] }])).toBe(declined);
  expect(await visit([{ ...group, people: [{ id: "me", left: true }] }])).toContain("Ya no estás en este grupo.");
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

test("two presses on the Admin leave confirmation start one request", () => {
  const me = { id: "me", name: "Ari", email: "ari@example.test", joined: true, photo: null, self: true, admin: false };
  let run: (() => void) | undefined;
  function Page() {
    const page = Admin({ id: "g", name: "Club", people: [me], names: [], leave: true });
    run = controls(page).find(c => c.run)?.run;
    return null;
  }
  renderToStaticMarkup(<Page />);
  changeRole.mockResolvedValueOnce("conflict");
  run!();
  run!();
  expect(changeRole).toHaveBeenCalledExactlyOnceWith("g", "me", "leave", undefined);
});

test("preferences keep a pinned phrase on multiple lines", () => {
  const html = renderToStaticMarkup(<ForYou id="g" muted={false} line={"Vamos\njuntos"} />);
  expect(html).toMatch(/<textarea[^>]*>Vamos\njuntos<\/textarea>/);
  expect(html).not.toMatch(/maxlength/i);
});

test.each([
  ["es", "ya tiene una invitación pendiente.", "ya está en el grupo."],
  ["en", "already has a pending invitation.", "is already in the group."],
] as const)("correcting an invitation distinguishes pending and member addresses in %s", (language, pending, member) => {
  const email = "ana@example.test";
  const invitation = { email, invitation: "other" };
  const render = (people: ComponentProps<typeof Editor>["people"]) => renderToStaticMarkup(
    <LanguageProvider language={language} theme={null}>
      <Editor group="g" close={vi.fn()} person={{ id: "a", name: "", email, invitation: "current" }} people={people} />
    </LanguageProvider>
  );
  expect(render([invitation])).toContain(email + " " + pending);
  expect(render([{ email }])).toContain(email + " " + member);
  expect(render([invitation, { email: email.toUpperCase() }])).toContain(email + " " + member);
});
