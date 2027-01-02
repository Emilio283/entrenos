import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { ConfirmForm } from "./confirm-form";
import { OpenInvitation } from "./confirm";
import { LanguageProvider } from "../language";

const origin = "https://example.test";
const destination = origin + "/g/club?welcome=1";
const success = { ok: true, redirected: true, url: destination };
const fetch = vi.fn();
const replace = vi.fn();
let root: ReturnType<typeof createRoot>;

function mount() {
  const doc = Object.assign(new EventTarget(), { documentElement: { dataset: {} } });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {} }));
  vi.stubGlobal("location", { origin, replace });
  vi.stubGlobal("fetch", fetch);
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  root = createRoot(host as unknown as HTMLElement);
}

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function profile(legacy = false) {
  mount();
  const photo = new File(["crop"], "profile.jpg", { type: "image/jpeg" });
  const fields = { name: "Ana", photo };
  const submitter = { name: "reject", value: "" };
  vi.stubGlobal("FormData", class extends FormData {
    constructor(form: typeof fields, button?: typeof submitter) {
      super();
      this.set("name", form.name);
      this.set("photo", form.photo);
      if (button?.name) this.set(button.name, button.value);
    }
  });
  let view!: ReturnType<typeof ConfirmForm>;
  function Page() {
    view = ConfirmForm({ children: <input name="name" defaultValue="Ana" />, legacy, submit: legacy ? "Join Club" : "Enter", reject: legacy ? "Not me" : undefined });
    return null;
  }
  act(() => root.render(<Page />));
  const preventDefault = vi.fn();
  function submit(button?: typeof submitter) {
    return view.props.onSubmit({ currentTarget: fields, preventDefault, nativeEvent: { submitter: button } });
  }
  return { submit, submitter, preventDefault, html: () => renderToStaticMarkup(view) };
}

it.each([[0, false], [500, true], [504, false]] as const)("keeps the name and photo and retries after %i (legacy %s)", async (status, legacy) => {
  const form = profile(legacy);
  if (status) fetch.mockResolvedValueOnce(new Response(null, { status }));
  else fetch.mockRejectedValueOnce(new TypeError("offline"));
  fetch.mockResolvedValueOnce(success);
  await act(async () => { await form.submit(); });
  expect(form.preventDefault).toHaveBeenCalled();
  expect(form.html()).toContain("Couldn’t save. Check your connection");
  expect(form.html()).toMatch(/role="alert".*<button [^>]*type="submit" data-kind="primary"[^>]*>Try again<\/button>/);
  expect(form.html().match(/<button /g)).toHaveLength(legacy ? 2 : 1);
  await act(async () => { await form.submit(); });
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [url, init] of fetch.mock.calls) {
    expect(url).toBe("/api/me/confirm");
    expect(init).toMatchObject({ method: "POST", mode: "same-origin", credentials: "same-origin", redirect: "follow" });
    expect(init.body.get("name")).toBe("Ana");
    expect(await init.body.get("photo").text()).toBe("crop");
    expect(init.body.has("reject")).toBe(false);
  }
  expect(replace).toHaveBeenCalledWith(destination);
});

it("locks both actions, preserves the reject submitter and frees them on pageshow", async () => {
  const form = profile(true);
  const pending = Promise.withResolvers<typeof success>();
  fetch.mockReturnValueOnce(pending.promise);
  act(() => { void form.submit(form.submitter); void form.submit(); });
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][1].body.has("reject")).toBe(true);
  expect(form.html()).toContain('aria-busy="true"');
  await act(async () => pending.resolve({ ...success, url: origin + "/no-soy" }));
  expect(replace).toHaveBeenCalledWith(origin + "/no-soy");
  act(() => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })); });
  expect(form.html()).not.toContain('aria-busy="true"');
  expect(form.html()).toContain('name="reject"');
  expect(form.html()).toContain("formNoValidate");
});

it.each([400, 403])("does not present %i as a network error", async status => {
  const form = profile();
  fetch.mockResolvedValueOnce(new Response(null, { status }));
  await act(async () => { await form.submit(); });
  expect(form.html()).toContain('role="alert"');
  expect(form.html()).not.toContain("Check your connection");
  expect(replace).not.toHaveBeenCalled();
});

it.each([{ ...success, url: "https://other.test/" }, { ...success, redirected: false }])("rejects an unsafe or missing redirect", async result => {
  const form = profile();
  fetch.mockResolvedValueOnce(result);
  await act(async () => { await form.submit(); });
  expect(replace).not.toHaveBeenCalled();
  expect(form.html()).toContain("Try again");
});

it.each([["es", "No pudimos abrir la invitación."], ["en", "We couldn’t open the invitation."]] as const)(
  "explains link failure in %s", async (language, sentence) => {
    mount();
    fetch.mockRejectedValue(new TypeError("offline"));
    let view!: ReactNode;
    function Page() {
      view = OpenInvitation({ id: "i", profile: false });
      return null;
    }
    await act(async () => root.render(<LanguageProvider language={language} theme={null}><Page /></LanguageProvider>));
    expect(renderToStaticMarkup(view)).toContain(sentence);
  });

it("retries rejection through its own row and keeps the original gold label", async () => {
  const form = profile(true);
  fetch.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce({ ...success, url: origin + "/no-soy" });
  await act(async () => { await form.submit(form.submitter); });
  expect(form.html()).toContain('role="alert"');
  expect(form.html()).not.toContain("Try again");
  expect(form.html()).toMatch(/data-kind="primary"[^>]*>Join Club<\/button>/);
  expect(form.html()).toContain('name="reject"');
  await act(async () => { await form.submit(form.submitter); });
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [, init] of fetch.mock.calls) expect(init.body.has("reject")).toBe(true);
  expect(replace).toHaveBeenCalledWith(origin + "/no-soy");
});

it("keeps the native multipart fallback before hydration", () => {
  const html = profile().html();
  expect(html).toContain('action="/api/me/confirm"');
  expect(html).toContain('method="post"');
  expect(html).toContain('encType="multipart/form-data"');
  expect(html).toContain('type="submit"');
});
