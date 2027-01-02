import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { PreferenceSaves, usePreferenceSaves } from "./save-notice";
import { Account } from "./account";

const refresh = vi.fn();
const transition = vi.fn((work: () => void) => work());
const settle = () => new Promise<void>(resolve => setImmediate(resolve));
const effects: (() => void | (() => void))[] = [];
const cleanups: (() => void)[] = [];
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useLayoutEffect: (effect: () => void) => effects.push(effect),
  useEffectEvent: (callback: () => void) => callback,
  useTransition: () => [false, transition],
}));
vi.mock("@/components/ui/track-back", () => ({ useOverlayBack: vi.fn() }));
vi.mock("@/components/ui/use-refresh", () => ({ useRefresh: () => refresh }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("./account-sessions", () => ({}));
vi.mock("./settings-groups", () => ({}));
vi.mock("./profile-groups", () => ({ useProfileSettings: () => ({}) }));
vi.mock("../group/phone-only", () => ({ useDesktop: () => false }));
vi.mock("../group/context", () => ({ useGroup: () => ({ id: "g", me: { id: "a", name: "Ana" } }) }));

afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function settings() {
  const browser = new EventTarget();
  const fetch = vi.fn().mockResolvedValue(Response.json({}));
  const doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", browser);
  vi.stubGlobal("fetch", fetch);
  let input!: React.ComponentProps<"input">;
  let logout!: React.ComponentProps<"form">;
  let switchAccount!: () => void;
  function collect(node: ReactNode) {
    Children.forEach(node, child => {
      if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(child)) return;
      if (child.type === "input") input = child.props;
      if (child.type === "form") logout = child.props;
      if (child.props.children === "Switch account") switchAccount = child.props.onClick!;
      collect(child.props.children);
    });
  }
  let saves!: NonNullable<ReturnType<typeof usePreferenceSaves>>;
  function Form() {
    saves = usePreferenceSaves()!;
    collect(Account({ page: true, email: "a@example.test", theme: null, language: null }));
    return null;
  }
  renderToStaticMarkup(<PreferenceSaves person="a"><Form /></PreferenceSaves>);
  const field = { value: "Ana", defaultValue: "Ana", required: true, blur() { input.onBlur?.(event); } };
  const event = { target: field, currentTarget: field } as unknown as React.FocusEvent<HTMLInputElement> & React.ChangeEvent<HTMLInputElement>;
  for (const effect of effects.splice(0)) {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
  }
  function type(value: string, focus = true) {
    if (focus) input.onFocus?.(event);
    field.value = value;
    input.onChange?.(event);
  }
  return {
    type, field, fetch, saves, leave: (name: string) => {
      if (name === "back") cleanups.splice(0).forEach(cleanup => cleanup());
      else if (name === "hidden") {
        doc.hidden = true;
        doc.dispatchEvent(new Event("visibilitychange"));
      } else browser.dispatchEvent(new Event(name));
    },
    escape: () => input.onKeyDown?.({ ...event, key: "Escape", nativeEvent: {}, preventDefault() {}, stopPropagation() {} } as unknown as React.KeyboardEvent<HTMLInputElement>),
    logout: () => logout.onSubmit?.({} as React.SubmitEvent<HTMLFormElement>), switchAccount,
  };
}

it.each(["back", "pagehide", "blur"])("saves a changed name once on %s and refreshes after success", async action => {
  const page = settings();
  page.type("  Ada  ");
  if (action === "blur") page.field.blur();
  else page.leave(action);
  expect(page.fetch).toHaveBeenCalledExactlyOnceWith("/api/me/preferences", expect.objectContaining({
    method: "PATCH", keepalive: true, body: JSON.stringify({ name: "Ada" }),
  }));
  page.field.blur();
  page.leave("back");
  page.leave("pagehide");
  await settle();
  expect(page.fetch).toHaveBeenCalledOnce();
  expect(refresh).toHaveBeenCalledOnce();
});

it.each(["", "   ", " Ana ", "x".repeat(41), "escape", "logout", "switch"])("does not save on Back after %s", action => {
  const page = settings();
  page.type(action);
  if (action === "escape") page.escape();
  if (action === "logout") page.logout();
  if (action === "switch") page.switchAccount();
  page.leave("back");
  page.leave("pagehide");
  expect(page.fetch).not.toHaveBeenCalled();
});

it("does not send a second copy when the field regains focus during a save", async () => {
  const page = settings();
  const pending = Promise.withResolvers<Response>();
  page.fetch.mockReturnValueOnce(pending.promise);
  page.type("Ada");
  page.field.blur();
  page.type("Ada");
  page.leave("back");
  expect(page.fetch).toHaveBeenCalledOnce();
  expect(refresh).not.toHaveBeenCalled();
  pending.resolve(Response.json({}));
  await settle();
  expect(refresh).toHaveBeenCalledOnce();
});

it("a failed Back save leaves the same name available to retry on blur", async () => {
  const page = settings();
  page.fetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
  page.type("Ada");
  page.leave("back");
  await settle();
  expect(refresh).not.toHaveBeenCalled();
  page.type("Ada");
  page.field.blur();
  await settle();
  expect(page.fetch).toHaveBeenCalledTimes(2);
  expect(refresh).toHaveBeenCalledOnce();
});

it("still saves on blur when typing went on after a Back that kept the page", async () => {
  const page = settings();
  page.type("Ana");
  page.leave("pagehide");
  page.type("Ada", false);
  page.field.blur();
  await settle();
  expect(page.fetch).toHaveBeenCalledOnce();
});

it.each([200, 500])("waits for the first name (%i) and sends only the latest pending name", async status => {
  const page = settings();
  const first = Promise.withResolvers<Response>();
  page.fetch.mockReturnValueOnce(first.promise);
  for (const name of ["Ada", "Bea", "Cleo"]) {
    page.type(name);
    page.field.blur();
  }
  expect(page.fetch).toHaveBeenCalledOnce();
  first.resolve(new Response(null, { status }));
  await settle();
  expect(page.fetch).toHaveBeenCalledTimes(2);
  expect(page.fetch.mock.calls[1][1].body).toBe(JSON.stringify({ name: "Cleo" }));
  expect(refresh).toHaveBeenCalledOnce();
});

it.each([
  ["pagehide", false], ["hidden", false], ["pagehide", true], ["hidden", true],
] as const)("sends the queued name immediately on %s (after Back: %s)", async (event, back) => {
  const page = settings();
  const first = Promise.withResolvers<Response>();
  page.fetch.mockReturnValueOnce(first.promise);
  page.type("Ada");
  page.field.blur();
  page.type("Bea");
  page.field.blur();
  expect(page.fetch).toHaveBeenCalledOnce();
  if (back) page.leave("back");
  expect(page.fetch).toHaveBeenCalledOnce();
  page.leave(event);
  expect(page.fetch).toHaveBeenLastCalledWith("/api/me/preferences", expect.objectContaining({
    keepalive: true, body: JSON.stringify({ name: "Bea" }),
  }));
  first.resolve(Response.json({}));
  await settle();
  expect(page.fetch).toHaveBeenCalledTimes(2);
});

it("sends the old name again when it returns while another one is being saved", async () => {
  const page = settings();
  const first = Promise.withResolvers<Response>();
  page.fetch.mockReturnValueOnce(first.promise);
  page.type("Ada");
  page.field.blur();
  page.type("Ana");
  page.field.blur();
  first.resolve(Response.json({}));
  await settle();
  expect(page.fetch.mock.calls.map(([, init]) => JSON.parse(init.body).name)).toEqual(["Ada", "Ana"]);
});

it.each([true, false])("finishes the name queue after in-app Back (blur first: %s)", async blur => {
  const page = settings();
  const first = Promise.withResolvers<Response>();
  page.fetch.mockReturnValueOnce(first.promise);
  page.type("Ada");
  page.field.blur();
  page.type("Bea");
  if (blur) page.field.blur();
  page.leave("back");
  expect(page.fetch).toHaveBeenCalledOnce();
  first.resolve(Response.json({}));
  await settle();
  expect(page.fetch.mock.calls.map(([, init]) => JSON.parse(init.body).name)).toEqual(["Ada", "Bea"]);
  expect(refresh).toHaveBeenCalledOnce();
});

it("does not put a pending name save in the navigation transition", async () => {
  const page = settings();
  const request = Promise.withResolvers<Response>();
  page.fetch.mockReturnValueOnce(request.promise);
  page.type("Ada");
  page.field.blur();
  page.leave("back");
  expect(page.fetch).toHaveBeenCalledOnce();
  expect(transition).not.toHaveBeenCalled();
  request.resolve(Response.json({}));
  await settle();
  expect(refresh).toHaveBeenCalledOnce();
});

it.each([false, true])("reports a failed name after Back without repeating it (lost answer: %s)", async lost => {
  const page = settings();
  vi.stubGlobal("navigator", { onLine: true });
  if (lost) page.fetch.mockRejectedValueOnce(new TypeError("lost"));
  else page.fetch.mockResolvedValueOnce(Response.json({}, { status: 500 }));
  page.type("  Ada  ");
  page.leave("back");
  await settle();
  expect(page.fetch).toHaveBeenCalledOnce();
  expect(page.saves.snapshot()).toEqual([{ person: "a", value: "  Ada  ", uncertain: lost }]);
});
