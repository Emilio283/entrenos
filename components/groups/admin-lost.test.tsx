import { act, Children, isValidElement, type ComponentProps, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { PersonMenu, type Row } from "./person-menu";
import { Invitations } from "./people-block";
import { Confirm } from "./decision";
import { SheetSlot } from "../ui/sheet";
import { Admin } from "./admin";
import { Editor } from "./editor";
import { TypeList } from "./type-list";
import { LanguageProvider } from "../language";

const { replace, refresh, role, type } = vi.hoisted(() => ({
  replace: vi.fn(), refresh: vi.fn(), role: vi.fn(), type: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({ changeRole: role, undoGroup: vi.fn() }));
vi.mock("@/app/g/[group]/admin/type-action", () => ({ changeType: type }));

const send = vi.fn();
let root: ReturnType<typeof createRoot>;
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function find(node: ReactNode, type: unknown): React.ReactElement<{ children?: ReactNode }> | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode }>(child)) continue;
    if (child.type === type) return child;
    const nested = find(child.props.children, type);
    if (nested) return nested;
  }
}

function mount(language: "en" | "es" = "en") {
  const doc = Object.assign(new EventTarget(), { documentElement: { dataset: {} } });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} }));
  vi.stubGlobal("location", new URL("https://example.test/g/g/admin"));
  vi.stubGlobal("fetch", send);
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  root = createRoot(host as unknown as HTMLElement);
  const me = { id: "me", name: "Ari", email: "ari@example.test", joined: true, photo: null, self: true, admin: true };
  const other = { ...me, id: "b", name: "Bea", email: "b@example.test", self: false, admin: false };
  const invited = { ...other, id: "c", invitation: "invite", joined: false };
  let page!: ReturnType<typeof Admin>;
  let editor!: ReturnType<typeof Editor>;
  function Rename(props: ComponentProps<typeof Editor>) {
    editor = Editor(props);
    return null;
  }
  const sheet = () => find(page, SheetSlot)!.props.children as React.ReactElement<ComponentProps<typeof Editor> & { onClose: () => void }>;
  function Page() {
    page = Admin({ id: "g", name: "Club", people: [other, me, invited], names: [], types: [] });
    return sheet()?.type === Editor ? <Rename {...sheet().props} /> : null;
  }
  act(() => root.render(<LanguageProvider language={language} theme={null}><Page /></LanguageProvider>));
  return {
    html: () => renderToStaticMarkup(<LanguageProvider language={language} theme={null}>{page}</LanguageProvider>),
    editor: () => renderToStaticMarkup(editor),
    rename: async () => {
      act(() => page.props.children[0].props.children.at(-1).props.onClick());
      act(() => editor.props.children.props.children[2].props.onChange({ target: { value: "My draft" } }));
      await act(async () => editor.props.children.props.onSubmit({ preventDefault() {} }));
    },
    close: () => act(() => editor.props.onClose()),
    sheet,
    types: () => find(page, TypeList) as React.ReactElement<ComponentProps<typeof TypeList>>,
    actOnPerson: (action: "promote" | "remove") => {
      const menu = find(page, PersonMenu) as React.ReactElement<ComponentProps<typeof PersonMenu>>;
      menu.props.select(action);
    },
    invitations: () => (find(page, Invitations) as React.ReactElement<ComponentProps<typeof Invitations<Row>>>).props,
    invited,
    confirm: () => (find(page, Confirm) as React.ReactElement<ComponentProps<typeof Confirm>>).props.run(),
  };
}

const member = () => Response.json({ groups: [{ id: "g", admin: false }] });
it.each(["es", "en"] as const)("keeps the refused name selectable and closes to the member view in %s", async language => {
  const page = mount(language);
  send.mockResolvedValueOnce(Response.json({ error: "forbidden" }, { status: 403 })).mockResolvedValueOnce(member());
  await page.rename();
  const html = page.editor();
  expect(html).toContain(language === "es" ? "Ya no podés editar este grupo." : "You can no longer edit this group.");
  expect(html).toMatch(/<input [^>]*readOnly=""[^>]*value="My draft"/);
  expect(html).toContain(language === "es" ? ">Cerrar</button>" : ">Close</button>");
  expect(html).not.toContain("data-leave");
  expect(page.html()).not.toMatch(/lucide-pencil|aria-haspopup="menu"|ari@example.test|b@example.test|lucide-trash/);
  page.close();
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/g/g/admin?view=people"));
});

it.each(["network", "server", "removed", "still admin", "check failed"])("keeps the editable name on %s", async reason => {
  const page = mount();
  if (reason === "network") send.mockRejectedValueOnce(new TypeError("offline"));
  else send.mockResolvedValueOnce(Response.json({}, { status: reason === "server" ? 500 : 403 }));
  if (reason === "check failed") send.mockRejectedValueOnce(new TypeError("offline"));
  else send.mockResolvedValueOnce(Response.json({ groups: [{ id: reason === "removed" ? "other" : "g", admin: true }] }));
  await page.rename();
  expect(page.sheet().type).toBe(Editor);
  expect(page.editor()).not.toContain("readOnly");
  expect(send).toHaveBeenCalledTimes(["network", "server"].includes(reason) ? 1 : 2);
});

it("removes type controls after a forbidden type change", async () => {
  const page = mount();
  send.mockResolvedValueOnce(member());
  type.mockResolvedValueOnce({ error: "forbidden" });
  let run!: () => Promise<void>;
  function Types() {
    const list = TypeList({ ...page.types().props, types: [{ id: "a", name: "Walk", shown: false, photo: null }] });
    run = list.props.children.at(-3).props.children[0].props.children.props.onClick;
    return null;
  }
  renderToStaticMarkup(<Types />);
  await act(async () => run());
  expect(page.html()).toContain("You can no longer edit this group.");
  expect(page.types()).toBeFalsy();
  expect(page.html()).not.toContain("readOnly");
});

it.each(["promote", "remove"] as const)("removes rights controls after a forbidden %s", async action => {
  const page = mount();
  send.mockResolvedValueOnce(member());
  role.mockResolvedValueOnce("forbidden");
  await act(async () => page.actOnPerson(action));
  if (action === "remove") await act(async () => page.confirm());
  expect(role).toHaveBeenCalledWith("g", "b", action, undefined);
  expect(page.html()).toContain("You can no longer edit this group.");
});

it("withdrawal checks membership before hiding invitations", async () => {
  const page = mount();
  send.mockResolvedValueOnce(new Response(null, { status: 403 })).mockResolvedValueOnce(member());
  const menu = page.invitations().menu!(page.invited) as React.ReactElement<ComponentProps<typeof PersonMenu>>;
  act(() => menu.props.select("remove"));
  const decision = page.invitations().below!(page.invited) as React.ReactElement<ComponentProps<typeof Confirm>>;
  await act(async () => decision.props.run());
  expect(send.mock.calls.map(([path]) => path)).toEqual(["/api/me/invitations", "/api/groups"]);
  expect(page.html()).toContain("You can no longer edit this group.");
  expect(page.html()).not.toContain("Share invitation");
});
