import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { Editor } from "./editor";
import { TypeEditor } from "./type-editor";

const refresh = vi.fn();

it("reuses a type request only while retrying in the same editor", () => {
  const run = vi.fn();
  let submit!: () => void;
  function Form() {
    const form = TypeEditor({ type: null, picture: "/example.jpg", title: "Add", close: vi.fn(), run, busy: false, error: "" }).props.children;
    submit = () => form.props.onSubmit({ preventDefault: vi.fn() });
    return null;
  }
  renderToStaticMarkup(<Form />);
  submit();
  submit();
  renderToStaticMarkup(<Form />);
  submit();
  const [first, retry, next] = run.mock.calls.map(([change]) => change.requestId);
  expect(first).toBeTruthy();
  expect(retry).toBe(first);
  expect(next).not.toBe(first);
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({}));

it.each(["name", "address", "invite", "type", "addType"])("marks only unsaved changes to a group %s", field => {
  const initial = field === "address" ? "a@example.test" : field === "invite" || field === "addType" ? "" : "Run";
  let step = 0;
  function Form() {
    const view = field === "type" || field === "addType" ? TypeEditor({
      type: field === "addType" ? null : { id: "custom", name: initial, photo: null, shown: true },
      picture: "/example.jpg", title: initial, close: vi.fn(), run: vi.fn(), busy: false, error: "",
    }) : Editor({
      group: "g", close: vi.fn(), rename: field === "name" ? initial : undefined,
      person: field === "address" ? { id: "a", name: "Ana", email: initial } : undefined,
    });
    const form = view.props.children;
    const input = Children.toArray(form.props.children as ReactNode).find(child =>
      isValidElement<{ value?: string }>(child) && child.props.value !== undefined);
    if (!isValidElement<{ "data-write-first"?: boolean; onChange: (event: { target: { value: string } }) => void }>(input)) throw new Error();
    expect(!!input.props["data-write-first"]).toBe(field === "addType");
    expect(!!form.props["data-draft"]).toBe(step === 1);
    if (step++ < 2) input.props.onChange({ target: { value: step === 1 ? "new" : initial } });
    return null;
  }
  renderToStaticMarkup(<Form/>);
  expect(step).toBe(3);
});

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

it.each(["invite", "edit"])("closes the form before refreshing after %s", async action => {
  const close = vi.fn();
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(new Response());
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("document", { querySelector: () => close.mock.calls.length ? null : {} });
  let submit: () => Promise<void>;
  function Form() {
    const form = Editor({ group: "g", close, rename: action === "edit" ? "Old" : undefined }).props.children;
    if (form.props["data-draft"]) submit = () => form.props.onSubmit({ preventDefault: vi.fn() });
    else Children.forEach(form.props.children, child => {
      if (isValidElement<{ onChange: (event: { target: { value: string } }) => void }>(child) &&
        (child.type === "textarea" || child.type === "input")) {
        child.props.onChange({ target: { value: action === "invite" ? "a@example.test" : "New" } });
      }
    });
    return null;
  }
  renderToStaticMarkup(<Form/>);
  await submit!();
  expect(close).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
});

it.each([
  ["Save", { rename: "Run" }],
  ["Save", { person: { id: "a", name: "Ana", email: "a@example.test" } }],
  ["Add", { person: { id: "a", name: "Ana", email: null } }],
  ["Add", {}],
])("says %s on the main button", (label, props) => {
  const html = renderToStaticMarkup(<Editor group="g" close={vi.fn()} {...props}/>);
  expect(html.match(/<button[^>]*type="submit"[^>]*>(.*?)<\/button>/)?.[1]).toBe(label);
});
