import { readFileSync } from "node:fs";
import { act, Activity, useLayoutEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { AddPeople, CreateGroup } from "./wizard";
import { LanguageProvider } from "../language";
import { useLeaveGuard } from "../ui/leave";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({}));

afterEach(() => vi.unstubAllGlobals());

it.each(["create", "invite"])("guards a fresh %s form again after discard, success and a cached return", async mode => {
  const doc = new EventTarget();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { document: doc, HTMLIFrameElement: class {} });
  vi.stubGlobal("HTMLInputElement", class {});
  vi.stubGlobal("HTMLTextAreaElement", class {});
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  const form = { current: {
    querySelector: (key: string) => key === "[data-leave]" ? { dataset: { leave: "Club" } } : null,
    querySelectorAll: () => [],
  } as unknown as HTMLElement };
  let page: ReturnType<typeof CreateGroup>;
  let guard: ReturnType<typeof useLeaveGuard>;
  function Visit() {
    const view = mode === "create" ? CreateGroup({ home: "/g/a", names: [], email: "a@example.test", left: 30 })
      : AddPeople({ id: "a", member: true, name: "Club", photo: null, people: [], missing: [], left: 30 });
    const current = useLeaveGuard(form);
    useLayoutEffect(() => { page = view; guard = current; });
    return null;
  }
  const visit = (visible: boolean) => act(() => {
    root.render(<Activity mode={visible ? "visible" : "hidden"}><Visit /></Activity>);
  });
  try {
    visit(true);
    for (const path of ["/g/a", "/g/b/admin", "/g/a"]) {
      const key = page!.key;
      const editor = page!.props.children;
      const exit = () => editor.props.finish(() => replace(path));
      expect(guard!.prompt).toBeUndefined();
      act(() => guard.leave(exit));
      expect(guard!.prompt).toBeDefined();
      if (path === "/g/a") act(() => guard.prompt!.props.discard());
      else {
        act(() => guard.stay());
        act(() => { exit(); });
      }
      expect(page!).toBeNull();
      await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith(path));
      visit(false);
      visit(true);
      expect(page!).not.toBeNull();
      expect(page!.key).not.toEqual(key);
    }
    act(() => guard.leave(vi.fn()));
    visit(false);
    visit(true);
    expect(guard!.prompt).toBeUndefined();
  } finally {
    act(() => root.unmount());
  }
});


it("guards a changed group photo or name and carries addresses back to the first step", () => {
  let step = 0;
  function Visit() {
    const editor = CreateGroup({ home: "/g/a", names: [], email: "a@example.test", left: 30 })!.props.children;
    const frame = editor.type(editor.props);
    const form = frame.props.children;
    const [first, second] = form.props.children[0].props.children;
    const { sample } = frame.props;
    if (frame.props.step === 2) {
      if (step++ === 4) second.props.fields.setValue("b@example.test");
      else frame.props.back();
    } else {
      const photos = first.props.children[1].props.children[0];
      const input = second.props.children[1];
      switch (step++) {
        case 0:
          expect(sample).toBeUndefined();
          photos[1].props.onClick();
          break;
        case 1:
          expect(sample).toBeTruthy();
          photos[0].props.onClick();
          break;
        case 2:
          expect(sample).toBeUndefined();
          input.props.onChange({ target: { value: "Club" } });
          break;
        case 3:
          expect(sample).toBe("Club");
          form.props.onSubmit({ preventDefault: vi.fn() });
          break;
        default:
          expect(sample).toBe("Club · b@example.test");
      }
    }
    return null;
  }
  renderToStaticMarkup(<Visit />);
  expect(step).toBe(7);
});

it("guards pasted addresses until the add form is cleared", () => {
  let step = 0;
  function Visit() {
    const editor = AddPeople({ id: "a", member: true, name: "Club", photo: null, people: [], missing: [], left: 30 })!.props.children;
    const frame = editor.type(editor.props);
    const fields = frame.props.children.props.children[2].props.fields;
    expect(frame.props.sample).toBe(step === 1 ? "b@example.test" : undefined);
    if (step++ < 2) fields.setValue(step === 1 ? "b@example.test" : "");
    return null;
  }
  renderToStaticMarkup(<Visit />);
  expect(step).toBe(3);
});

it("keeps the shared invitation status row 56px tall even before an error", () => {
  const html = renderToStaticMarkup(<AddPeople id="a" member name="Club" photo={null} people={[]} missing={[]} left={30} />);
  expect(html).toMatch(/id="invite-status" role="status"[^>]*><\/div><button[^>]*type="submit"/);
  const home = readFileSync(new URL("./home.module.css", import.meta.url), "utf8");
  const wizard = readFileSync(new URL("./wizard.module.css", import.meta.url), "utf8");
  expect(home).not.toMatch(/\[role=status\]:empty\s*\{[^}]*display: none/);
  expect(wizard).toMatch(/\.quota\[role\]\s*\{[^}]*min-height: 56px/);
});

it("removes resize handles from shared textareas including the invitation field", () => {
  const fields = readFileSync(new URL("../ui/field.module.css", import.meta.url), "utf8");
  const wizard = readFileSync(new URL("./wizard.module.css", import.meta.url), "utf8");
  expect(fields).toMatch(/textarea\.field\s*\{[^}]*resize: none/);
  expect(wizard).not.toMatch(/resize:\s*(vertical|horizontal|both)/);
});

it.each([
  ["es", "ana@example.test ya tiene una invitación pendiente.", "bea@example.test ya está en el grupo."],
  ["en", "ana@example.test already has a pending invitation.", "bea@example.test is already in the group."],
] as const)("names the first blocked address in a pasted list in %s", (language, pending, member) => {
  const people = [{ email: "ana@example.test", invitation: true }, { email: "Bea@example.test" }];
  function Visit({ list }: { list: string }) {
    const editor = AddPeople({ id: "a", member: true, name: "Club", photo: null, people, missing: [], left: 30 })!.props.children;
    const form = editor.type(editor.props).props.children;
    const fields = form.props.children[2].props.fields;
    if (!fields.value) fields.setValue("new@example.test; " + list);
    return form;
  }
  const render = (list: string) => renderToStaticMarkup(
    <LanguageProvider language={language} theme={null}><Visit list={list} /></LanguageProvider>
  );
  const html = render("ANA@example.test, bea@example.test");
  expect(html).toContain(pending);
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>/);
  expect(render("bea@example.test, ana@example.test")).toContain(member);
  expect(render("ok@example.test")).not.toContain('aria-invalid="true"');
});
