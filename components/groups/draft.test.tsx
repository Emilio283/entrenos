import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { Editor } from "./editor";
import { TypeEditor } from "./type-editor";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({}));

it.each(["name", "address", "invite", "type"])("marks only unsaved changes to a group %s", field => {
  const initial = field === "address" ? "a@example.test" : field === "invite" ? "" : "Run";
  let step = 0;
  function Form() {
    const view = field === "type" ? TypeEditor({
      type: { id: "custom", name: initial, photo: null, shown: true },
      picture: "/example.jpg", title: initial, close: vi.fn(), run: vi.fn(), busy: false, error: "",
    }) : Editor({
      group: "g", close: vi.fn(), rename: field === "name" ? initial : undefined,
      person: field === "address" ? { id: "a", name: "Ana", email: initial } : undefined,
    });
    const form = view.props.children;
    const input = Children.toArray(form.props.children as ReactNode).find(child =>
      isValidElement<{ value?: string }>(child) && child.props.value !== undefined);
    if (!isValidElement<{ onChange: (event: { target: { value: string } }) => void }>(input)) throw new Error();
    expect(!!form.props["data-draft"]).toBe(step === 1);
    expect(form.props["data-leave"] !== undefined).toBe(step === 1);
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
  await Promise.all([submit!(), submit!()]);
  expect(close).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  fetch.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(new Response());
  await submit!();
  expect(close).toHaveBeenCalledTimes(2);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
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
