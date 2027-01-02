import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import { editWorkout, joinWorkout, RequestError, saveWorkout, type Draft } from "@/lib/client/workouts";
import { LanguageProvider } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import { Editor } from "./editor";
import { Picker } from "./picker";

const hooks = vi.hoisted(() => ({ index: 0, values: [] as unknown[] }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState(initial: unknown) {
    const i = hooks.index++;
    if (!(i in hooks.values)) hooks.values[i] = typeof initial === "function" ? initial() : initial;
    return [hooks.values[i], (next: unknown) => {
      hooks.values[i] = typeof next === "function" ? next(hooks.values[i]) : next;
    }];
  },
}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/client/workouts", async original => ({
  ...await original<typeof import("@/lib/client/workouts")>(), editWorkout: vi.fn(), joinWorkout: vi.fn(), saveWorkout: vi.fn(),
}));
let day = "2027-01-01";
vi.mock("@/components/group/context", async original => ({
  ...await original<typeof import("@/components/group/context")>(), useGroup: () => ({
  id: "g", name: "My group", members, history: members, me: members[0], types, today: day, timeZone: "America/Montevideo",
}) }));

const types = [{ id: "rowing", name: "Rowing", photo: null, own: true, shown: false }];
const members = ["Me", "Ana", "Bea"].map(name => ({ name, id: name, photo: null, joined: true }));
const post: Post = {
  id: "w", date: "2027-01-01", createdAt: "", type: "gym", mine: true,
  people: members.map(p => p.id), notes: [],
  photos: [{ by: "Ana", id: "photo", once: true, opened: false, seenBy: [] }],
};
const onBack = vi.fn();
const onSaved = vi.fn();

type Action = {
  children?: ReactNode; label?: string; "aria-label"?: string; "aria-pressed"?: boolean;
  disabled?: boolean; onClick?: () => void | Promise<void>;
};

function render(language: "en" | "es" = "en", initial?: Draft, posts: Post[] = initial ? [] : [post]) {
  let picker!: Parameters<typeof Picker>[0];
  hooks.index = 0;
  const buttons = new Map<string, Action>();
  function collect(node: ReactNode) {
    Children.forEach(node, child => {
      if (!isValidElement<Action>(child)) return;
      if (child.type === Picker) {
        picker = child.props as typeof picker;
        return collect(Picker(picker));
      }
      const props = child.props;
      if (props.onClick) buttons.set(props["aria-label"] ?? props.label ?? String(props.children), props);
      collect(props.children);
    });
  }
  function Form() {
    const editor = Editor({ initial, post: initial ? undefined : post, posts, onBack, onSaved, onDeleted: vi.fn() });
    collect(editor);
    return editor;
  }
  const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}><Form /></LanguageProvider>);
  return { html, picker, button: (name: string) => buttons.get(name)! };
}

beforeEach(() => {
  hooks.values = [];
  vi.clearAllMocks();
});

test("only changes to existing workouts need the leave question", () => {
  expect(render().html).not.toContain("data-leave=");
  render().button("Bea").onClick!();
  expect(render().html).toContain("data-leave=");
  render().button("Bea").onClick!();
  expect(render().html).not.toContain("data-leave=");
  hooks.values = [];
  expect(render("en", { id: "new", people: ["Me"], type: "gym", photo: null, once: false, note: "draft" }).html)
    .not.toContain("data-leave=");
});

test("without a photo removal is immediate and closing discards the edit", () => {
  render().button("Bea").onClick!();
  const form = render();
  expect(form.button("Bea")["aria-pressed"]).toBe(false);
  expect(form.html).not.toContain("Their photo will be deleted.");
  form.button("Back").onClick!();
  expect(onBack).toHaveBeenCalledOnce();
  expect(editWorkout).not.toHaveBeenCalled();
  expect(post.people).toContain("Bea");
});

test("the inline question cancels without changing the selection, and confirmation alone does not save", () => {
  render("es").button("Ana").onClick!();
  const question = render("es");
  expect(question.html).toContain("Se borra su foto.");
  expect(question.html).not.toContain("<dialog");
  expect(question.button("Guardar").disabled).toBe(true);
  question.button("Cancelar").onClick!();
  expect(render().button("Ana")["aria-pressed"]).toBe(true);
  render().button("Ana").onClick!();
  expect(render().html).toContain("Their photo will be deleted.");
  render().button("Remove").onClick!();
  expect(render().button("Ana")["aria-pressed"]).toBe(false);
  render().button("Back").onClick!();
  expect(editWorkout).not.toHaveBeenCalled();
  expect(post.photos).toHaveLength(1);
});

test("an unconfirmed edit locks the form and repeats the confirmed changes", async () => {
  expect(render().html).toContain('data-reserve="true"');
  const saved = { ...post, people: ["Me", "Bea"], photos: [] };
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError("network")).mockResolvedValueOnce(saved);
  render().button("Ana").onClick!();
  render().button("Remove").onClick!();
  await render().button("Save").onClick!();
  const failed = render();
  expect(failed.html.match(/role="alert"/g)).toHaveLength(1);
  expect(failed.html).toMatch(/<div[^>]*role="alert" data-reserve="true">We couldn’t confirm the save.[^<]*<\/div><button[^>]*>Try again<\/button>/);
  expect(failed.button("Ana")["aria-pressed"]).toBe(false);
  expect(onSaved).not.toHaveBeenCalled();
  expect(failed.html).toContain("inert=");
  await failed.button("Try again").onClick!();
  expect(vi.mocked(editWorkout).mock.calls[1]).toEqual(vi.mocked(editWorkout).mock.calls[0]);
  expect(editWorkout).toHaveBeenCalledWith("g", "w", expect.objectContaining({
    remove: ["Ana"], removePhotos: ["photo"],
  }), "Me");
  expect(onSaved).toHaveBeenCalledWith(saved, null);
});

test.each([["es", "Volvé a elegir la foto."], ["en", "Choose the photo again."]] as const)(
  "a restored one-time draft uses the switch row for the reminder in %s", (language, message) => {
    const draft = { id: "new", people: ["Me"], type: "gym", once: true, photo: null };
    const missing = render(language, draft).html;
    expect(missing).toContain(message);
    expect(missing).not.toContain('role="switch"');
    hooks.values = [];
    const replaced = render(language, { ...draft, photo: new Blob(["photo"]) }).html;
    expect(replaced).not.toContain(message);
    expect(replaced).toMatch(/role="switch"[^>]*aria-checked="true"/);
  },
);

test("a lost answer keeps the new form locked, including after leaving, and repeats the same save", async () => {
  const draft = { id: "new", people: ["Me", "Ana"], type: "rowing", note: "My note", photo: new Blob(["photo"]), once: true };
  types[0].shown = true;
  vi.mocked(saveWorkout).mockRejectedValueOnce(new RequestError("network")).mockResolvedValueOnce(post);
  try {
    render("en", draft).picker.choose("rowing");
    await vi.waitFor(() => expect(render("en", draft).button("Try again")).toBeDefined());
    const failed = render("en", draft);
    expect(failed.html).toContain('data-draft="Me"');
    expect(failed.html).toContain("My group");
    expect(failed.html).toContain("My note");
    expect(failed.html).toContain("Rowing");
    expect(failed.html).toContain("inert=");
    expect(failed.html).not.toContain("Discard draft");
    expect(failed.button("Ana")["aria-pressed"]).toBe(true);
    expect(failed.picker.draft.photo).toBe(draft.photo);
    failed.button("Back").onClick!();
    hooks.values = [];
    const resumed = render("en", onBack.mock.calls[0][0]);
    expect(resumed.html).toContain("inert=");
    expect(resumed.html).toContain("We couldn’t confirm the save.");
    await resumed.button("Try again").onClick!();
    expect(saveWorkout).toHaveBeenCalledTimes(2);
    expect(vi.mocked(saveWorkout).mock.calls[1]).toEqual(vi.mocked(saveWorkout).mock.calls[0]);
    expect(onSaved).toHaveBeenCalledWith(post, null);
  } finally {
    types[0].shown = false;
  }
});

test.each(["failed", "offline"])("a %s response leaves the new workout editable", async reason => {
  const draft = { id: "new", people: ["Me"], type: "gym", note: "Keep", photo: null, once: false };
  vi.stubGlobal("navigator", { onLine: reason !== "offline" });
  vi.mocked(saveWorkout).mockRejectedValueOnce(new RequestError(reason === "offline" ? "network" : reason));
  try {
    render("en", draft).picker.choose("gym");
    await vi.waitFor(() => expect(render("en", draft).button("Try again")).toBeDefined());
    const failed = render("en", draft);
    expect(failed.html).toContain("Couldn’t save");
    expect(failed.html).not.toContain("inert=");
    failed.button("Ana").onClick!();
    expect(render("en", draft).picker.draft.people).toContain("Ana");
    expect(render("en", draft).html).not.toContain("Couldn’t save");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a confirmed edit failure unlocks corrections", async () => {
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError("failed"));
  await render().button("Save").onClick!();
  const failed = render();
  expect(failed.html).not.toContain("inert=");
  expect(failed.button("Try again")).toBeDefined();
  failed.button("Bea").onClick!();
  expect(render().button("Save")).toBeDefined();
});

test("a refused join keeps its question and unlocks the fields", async () => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const draft = { id: "new", people: ["Me"], type: "gym", note: "My note", photo: new Blob(), once: false };
  const target = { ...post, mine: false };
  try {
    vi.mocked(joinWorkout).mockRejectedValueOnce(new RequestError("failed")).mockResolvedValueOnce(target);
    await render("en", draft, [target]).button("Yes, add my photo").onClick!();
    const failed = render("en", draft, [target]);
    expect(failed.html).not.toContain("inert=");
    expect(failed.html).toContain("My note");
    expect(failed.html).toContain("Same workout?");
    await failed.button("Try again").onClick!();
    expect(vi.mocked(joinWorkout).mock.calls[1]).toEqual(vi.mocked(joinWorkout).mock.calls[0]);
    expect(onSaved).toHaveBeenCalledWith(target, draft.photo);
  } finally {
    vi.useRealTimers();
  }
});

test("joining retries the same target after leaving and only refreshes an already attached photo", async () => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const draft = { id: "new", people: ["Me"], type: "gym", note: "My note", photo: new Blob(["photo"]), once: true };
  const target = { ...post, mine: false };
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  try {
    vi.mocked(joinWorkout).mockRejectedValueOnce(new RequestError("network"))
      .mockRejectedValueOnce(new RequestError("already_attached"));
    await render("en", draft, [target]).button("Yes, add my photo").onClick!();
    const failed = render("en", draft, [target]);
    expect(failed.html).toContain("Same workout?");
    expect(failed.html).toContain("My note");
    expect(failed.html).toContain("inert=");
    failed.button("Back").onClick!();
    hooks.values = [];
    const resume = (posts = [target]) => render("en", onBack.mock.calls[0][0], posts);
    await resume().button("Try again").onClick!();
    expect(joinWorkout).toHaveBeenLastCalledWith("g", post.id, draft.photo, true, draft.note, "Me", post.date, draft.id);
    expect(fetch).not.toHaveBeenCalled();
    vi.useRealTimers();
    await resume().button("Try again").onClick!();
    expect(refresh).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(new Response());
    await resume().button("Try again").onClick!();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/me/bell", "/api/me/bell"]);
    expect(refresh).toHaveBeenCalledOnce();
    const saved = { ...target, photos: [{ ...post.photos[0], by: "Me" }] };
    await resume([saved]).button("View saved workout").onClick!();
    expect(onSaved).toHaveBeenCalledWith(saved, null);
    expect(joinWorkout).toHaveBeenCalledTimes(2);
    expect(saveWorkout).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

test("a new photo can be enlarged separately from changing it, even when marked view once", () => {
  const initial = { id: "new", people: ["Me"], type: "gym", photo: new Blob(["photo"]), once: true };
  const html = renderToStaticMarkup(<LanguageProvider language="es" theme={null}>
    <Editor initial={initial} posts={[]} onBack={onBack} onSaved={onSaved} onDeleted={vi.fn()}/>
  </LanguageProvider>);
  expect(html).toMatch(/Cambiar foto.*Ampliar foto.*background-size:contain.*Ver una vez.*Con quién.*<h3>Actividad<\/h3>/);
  expect(html).toContain('role="switch"');
});

test("editing a stored one-time photo keeps the switch locked and never loads a preview", () => {
  const photo = { ...post.photos[0], by: "Me", seenBy: ["Ana"] };
  const saved = { ...post, photos: [photo] };
  const html = renderToStaticMarkup(<LanguageProvider language="en" theme={null}>
    <Editor post={saved} posts={[saved]} onBack={onBack} onSaved={onSaved} onDeleted={vi.fn()}/>
  </LanguageProvider>);
  expect(html).toContain("Change photo");
  expect(html).toContain("Remove photo");
  expect(html).toMatch(/role="switch"[^>]*disabled/);
  expect(html).not.toMatch(/Enlarge photo|\/api\/photos\//);
});

test("a removed type refreshes the open picker without discarding the draft", async () => {
  const initial = { id: "new", note: "Keep this", photo: new Blob(["image"]), once: true,
    type: "rowing", people: ["Me", "Ana"] };
  types[0].shown = true;
  refresh.mockImplementationOnce(() => { types[0].shown = false; });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  vi.mocked(saveWorkout).mockRejectedValueOnce(new RequestError("type_removed"));
  try {
    const before = render("en", initial);
    expect(before.html).toContain("Rowing");
    before.picker.choose("rowing");
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    const { html, picker } = render("en", initial);
    expect(html).toContain("That type is no longer available.");
    expect(html).not.toContain("Rowing");
    expect(picker.draft).toEqual({ ...initial, type: "otro" });
    expect(picker.draft.photo).toBe(initial.photo);
  } finally {
    types[0].shown = false;
    vi.unstubAllGlobals();
  }
});

test("a same-day suggestion expires at midnight without losing the draft", async () => {
  day = "2026-12-31";
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T02:59:59Z"));
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const tagged = { ...post, date: day, mine: false };
  const draft = { id: "new", type: "gym", note: "Keep", photo: new Blob(), once: false, people: ["Me"] };
  try {
    const form = render("en", draft, [tagged]);
    expect(form.html).toContain("Same workout?");
    vi.advanceTimersByTime(1000);
    await form.button("Yes, add my photo").onClick!();
    expect(joinWorkout).not.toHaveBeenCalled();
    day = "2027-01-01";
    const after = render("en", draft, [tagged]);
    expect(after.html).not.toContain("Same workout?");
    expect(after.picker.draft).toBe(draft);
  } finally {
    day = "2027-01-01";
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

test("holds the refresh while the missing workout message is on screen", async () => {
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError("unavailable"));
  render().button("Bea").onClick!();
  await render().button("Save").onClick!();
  const { html } = render();
  expect(html).toContain("This workout no longer exists.");
  expect(html).toContain("Back to group");
  expect(html).toContain("data-draft=");
  expect(onBack).not.toHaveBeenCalled();
});

test("the last no saves when the server asked, and only returns to the form when asked after the photo", async () => {
  const mine: Post = { ...post, mine: false, photos: [] };
  const draft: Draft = { id: "new", type: "gym", people: ["Me"], once: false, photo: new Blob(["x"]) };
  render("en", draft, [mine]).button("No, another one").onClick!();
  expect(saveWorkout).not.toHaveBeenCalled();
  vi.mocked(saveWorkout).mockRejectedValueOnce(new RequestError("same_day", ["w"])).mockResolvedValueOnce(mine);
  const form = render("en", draft, [mine]);
  form.picker.choose!("gym");
  await vi.waitFor(() => expect(render("en", draft, [mine]).button("No, another one")).toBeDefined());
  render("en", draft, [mine]).button("No, another one").onClick!();
  await vi.waitFor(() => expect(saveWorkout).toHaveBeenCalledTimes(2));
  expect(vi.mocked(saveWorkout).mock.calls[1][1].confirmed).toContain("w");
});
