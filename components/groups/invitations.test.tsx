import { readFileSync } from "node:fs";
import { Children, isValidElement, type ReactNode, type ComponentProps } from "react";
import { changeMember } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ConfirmProfile } from "../entry/confirm";
import { Entry } from "../entry/entry";
import { Invitation } from "./invitation";
import { LanguageProvider } from "../language";
import { useGroupUndo } from "./undo";
import { Confirm } from "./decision";
import { Admin } from "./admin";
import { emailDraft, sharePath } from "./share-invitation";
import { SheetSlot } from "../ui/sheet";
import { additions, Editor } from "./editor";

vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useTransition: () => [false, (work: () => void) => work()],
}));
const account = vi.hoisted(() => vi.fn());
vi.mock("@/lib/access", () => ({ currentAccount: account }));
vi.mock("@/lib/preferences", () => ({ preferences: async () => ({ language: "es" }) }));
vi.mock("@/lib/login", () => ({ localAccounts: () => [] }));
const { toast, undoGroup } = vi.hoisted(() => ({ toast: vi.fn(), undoGroup: vi.fn() }));
vi.mock("../ui/undo", () => ({ useUndo: () => toast }));
const { back, changeRole } = vi.hoisted(() => ({ back: vi.fn(), changeRole: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), back }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({ undoGroup, changeRole }));
vi.mock("./type-list", () => ({ TypeList: () => null }));

test.each([["es", "Volvé a enviar el enlace"], ["en", "Send the link again"]] as const)(
  "after undoing a correction, explain the replacement link in %s", async (language, message) => {
    function Offer() {
      const offer = useGroupUndo();
      offer("receipt", { restored: "share" });
      return null;
    }
    toast.mockClear();
    renderToStaticMarkup(<LanguageProvider language={language} theme={null}><Offer /></LanguageProvider>);
    const undo = toast.mock.calls[0][1];
    undoGroup.mockResolvedValueOnce(null);
    await expect(undo()).rejects.toThrow();
    expect(toast).toHaveBeenCalledTimes(1);
    undoGroup.mockResolvedValueOnce("g");
    await undo();
    expect(toast).toHaveBeenLastCalledWith(expect.stringContaining(message));
  });

test.each([true, false])("personal group preferences precede people for admin=%s", admin => {
  const me = { id: "me", name: "Ari", email: "ari@example.test", joined: true, photo: null, self: true, admin };
  const html = renderToStaticMarkup(<Admin id="g" name="Club" people={[me]} names={[]}
    types={admin ? [] : undefined} line="Morning swim" />);
  expect(html).toMatch(/For you.*role="switch" aria-checked="true".*Morning swim.*People.*Leave group/);
  expect(html.match(/role="switch"/g)).toHaveLength(1);
  expect(html.includes("Delete group")).toBe(admin);
  expect(html).not.toContain("lucide-link");
});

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

test("a long pending address yields space to Share without wrapping or moving the menu", () => {
  const email = "very.long.".repeat(6) + "name@example.test";
  const person = { id: "a", name: "Ana", invitation: "i", email, joined: false, photo: null, self: false, admin: false };
  const html = renderToStaticMarkup(<Admin id="g" name="Club" people={[person]} names={[]} types={[]} />);
  expect(html).toContain(`<strong>${email}</strong>`);
  expect(html).toMatch(/data-open="false".*inert="".*WhatsApp.*lucide-mail.*Copy link.*Share invitation.*aria-haspopup="menu"/);
  const css = readFileSync("components/groups/groups.module.css", "utf8");
  expect(css).toMatch(/\.person strong, \.person small,[^{]+\{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis/);
  expect(css).toMatch(/\.identity \{[^}]*flex: 1;[^}]*min-width: 0;/);
  expect(css).not.toMatch(/\.person[^{]*\{[^}]*flex-wrap: wrap/);
  expect(css).not.toMatch(/\.rail\[data-open=true\][^{]*\.identity/);
  expect(css).toMatch(/\.person \{[^}]*min-height: 61px/);
  expect(css).toMatch(/\.rail button \{[^}]*align-items: center;[^}]*justify-content: center/);
  expect(css).toMatch(/\.rail button > svg \{ translate: none/);
  expect(css).toMatch(/\.rail \{[^}]*height: 44px/);
  expect(css).toMatch(/\.rail\[data-open=true\] > div \{ width: 132px/);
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

test("the add sheet puts existing members with no address before the new addresses", () => {
  const ana = { id: "ana", name: "Ana", joined: false, email: null, photo: null, self: false, admin: false, count: 48 };
  const render = (email: string | null) => renderToStaticMarkup(<Editor group="home" close={vi.fn()}
    people={[{ ...ana, email }, { ...ana, name: "Bea", id: "b", email: "b@example.test" }]} edit={vi.fn()} />);
  const html = render(null);
  expect(html).toContain("Already in the group?");
  expect(html).toContain("48 workouts");
  expect(html.indexOf("Ana")).toBeLessThan(html.indexOf("<textarea"));
  expect(html).not.toContain("Bea");
  expect(render("ana@example.test")).not.toContain("Already in the group?");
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
    const page = Admin({ id: "home", name: "Home", people: [ana], names: [], types: [] });
    const slot = Children.toArray(page.props.children).find(child => isValidElement(child) && child.type === SheetSlot);
    const editor = isValidElement<Control>(slot) && slot.props.children;
    const props = isValidElement<ComponentProps<typeof Editor>>(editor) ? editor.props : undefined;
    const fields = controls(Editor(props ?? { close: vi.fn() }));
    if (!props) {
      controls(page).find(c => c.onClick && Children.toArray(c.children).includes(entry))!.onClick!();
    } else if (!props.person) {
      fields.find(c => c.onClick && Children.toArray(c.children).some(child =>
        isValidElement<Control>(child) && child.props.children === "Ana"))!.onClick!();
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

test("the withdrawal confirmation only mentions a link for people without an account", () => {
  function render(joined: boolean) {
    const person = { id: "b", invitation: "i", email: "b@example.test", name: "Bea", photo: null, joined, admin: false, self: false };
    return renderToStaticMarkup(<Confirm decision={{ action: "remove", person }} people={[person]}
      name="Home" busy={false} error="" close={vi.fn()} run={vi.fn()} />);
  }
  expect(render(true)).toContain("b@example.test");
  expect(render(true)).not.toContain("link");
  expect(render(false)).toContain("through the link");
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
