import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { editWorkout, joinWorkout, RequestError, saveWorkout, type Draft } from "@/lib/client/workouts";
import { readDraft, storeDraft, clearDrafts } from "@/lib/client/drafts";
import { mutate } from "@/app/api/groups/[group]/workouts/mutate";
import { standardTypes } from "@/lib/domain/group-types";
import type { State } from "@/lib/domain/types";
import { LanguageProvider } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import { SheetStep } from "@/components/ui/sheet";
import { Confirmation, type ConfirmationProps } from "@/components/ui/confirmation";
import { Editor, TextVersion, watchVersions } from "./editor";
import { Picker } from "./picker";

const hooks = vi.hoisted(() => ({ index: 0, values: [] as unknown[] }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useRef(initial: unknown) {
    const i = hooks.index++;
    return hooks.values[i] ??= { current: initial };
  },
  useState(initial: unknown) {
    const i = hooks.index++;
    if (!(i in hooks.values)) hooks.values[i] = typeof initial === "function" ? initial() : initial;
    return [hooks.values[i], (next: unknown) => {
      hooks.values[i] = typeof next === "function" ? next(hooks.values[i]) : next;
    }];
  },
}));
vi.mock("@/lib/client/image", () => ({ shrink: async (file: File) => file }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/client/workouts", async original => ({
  ...await original<typeof import("@/lib/client/workouts")>(), editWorkout: vi.fn(), joinWorkout: vi.fn(), saveWorkout: vi.fn(),
}));
let state: State;
const deletePhoto = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/storage", () => ({ deletePhoto }));
vi.mock("@/lib/today", () => ({ today: async () => day }));
vi.mock("@/lib/access", () => ({ currentAccount: async () => ({
  state, person: state.people[0], email: state.people[0].email,
}) }));
vi.mock("@/lib/state", () => ({ updateState: async (change: (current: State) => State) => state = change(state) }));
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
const onDraft = vi.fn<(value: Draft) => void>();
const onSaved = vi.fn();
const onDeleted = vi.fn();

type Action = {
  ref?: React.RefObject<HTMLButtonElement | null>;
  children?: ReactNode; label?: string; "aria-label"?: string; "aria-pressed"?: boolean;
  type?: string; onChange?: (event: { target: { files: File[]; value: string } }) => Promise<void>;
  disabled?: boolean; onClick?: () => void | Promise<void>;
};

function render(language: "en" | "es" = "en", initial?: Draft, posts: Post[] = initial ? [] : [post], editing = post) {
  let dismiss!: () => void;
  let question!: ConfirmationProps;
  let picker!: Parameters<typeof Picker>[0];
  let select!: (file: File) => Promise<void>;
  hooks.index = 0;
  const buttons = new Map<string, Action>();
  function collect(node: ReactNode) {
    Children.forEach(node, child => {
      if (!isValidElement<Action>(child)) return;
      if (child.type === "input" && child.props.type === "file") {
        const change = child.props.onChange;
        select = async file => {
          if (child.props.disabled) throw new Error("Photo input is disabled");
          await change!({ target: { files: [file], value: "" } });
        };
      }
      if (child.type === SheetStep) dismiss = (child.props as React.ComponentProps<typeof SheetStep>).onClose;
      if (child.type === Confirmation) question = child.props as ConfirmationProps;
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
    const editor = Editor({ initial, post: initial ? undefined : editing, posts, onDraft, onBack, onSaved, onDeleted });
    hooks.values.length = hooks.index;
    collect(editor);
    return editor;
  }
  const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}><Form /></LanguageProvider>);
  return { html, picker, select, question, dismiss, button: (name: string) => buttons.get(name)! };
}

beforeEach(() => {
  hooks.values = [];
  vi.clearAllMocks();
});

test.each([true, false])("removing a photo moves focus without scrolling, photo button present=%s", present => {
  const own = { ...post, photos: [{ ...post.photos[0], by: "Me" }] };
  const form = render("en", undefined, [own], own);
  const photo = vi.fn();
  const save = vi.fn();
  const ref = form.button("Change photo").ref;
  if (present && ref) ref.current = { focus: photo } as unknown as HTMLButtonElement;
  form.button("Save").ref!.current = { focus: save } as unknown as HTMLButtonElement;
  form.button("Remove photo").onClick!();
  expect(present ? photo : save).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  expect(present ? save : photo).not.toHaveBeenCalled();
  expect(render("en", undefined, [own], own).button("Remove photo")).toBeUndefined();
});

test("the private photo question opens with Cancel enabled and returns focus to Save", async () => {
  const own = { ...post, photos: [{ ...post.photos[0], by: "Me" }], notes: [{ by: "Me", text: "Private" }] };
  const form = () => render("en", undefined, [own], own);
  form().picker.onRemove!();
  const save = form().button("Save");
  save.onClick!();
  const { question, html } = form();
  expect(html).not.toMatch(/<fieldset[^>]*disabled/);
  expect(question.busyLabel).toBeUndefined();
  expect(html).toMatch(/<button[^>]*data-kind="quiet"[^>]*>Cancel<\/button>/);
  expect(question.returnFocus).toBeDefined();
  expect(question.returnFocus).toBe(save.ref);
  question.onCancel();
  expect(form().button("Save").ref).toBe(question.returnFocus);
  expect(editWorkout).not.toHaveBeenCalled();

  form().picker.onRemove!();
  form().button("Save").onClick!();
  const { onConfirm } = form().question;
  vi.mocked(editWorkout).mockResolvedValueOnce({ ...own, notes: [], photos: [] });
  await Promise.all([onConfirm(), onConfirm()]);
  expect(editWorkout).toHaveBeenCalledOnce();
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

test.each(["network", "failed"])("an unconfirmed edit (%s) locks the form and repeats the confirmed changes", async code => {
  expect(render().html).toContain('data-reserve="true"');
  const saved = { ...post, people: ["Me", "Bea"], photos: [] };
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError(code)).mockResolvedValueOnce(saved);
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

test.each([500, 502, 504, "broken"] as const)("a stored workout with a %s answer stays locked until retry succeeds", async status => {
  const client = await vi.importActual<typeof import("@/lib/client/workouts")>("@/lib/client/workouts");
  const draft = { id: "new", people: ["Me"], type: "gym", note: "First", photo: null, once: false };
  state = {
    people: members.map(person => ({ ...person, email: "me@example.test", language: null, theme: null, messages: {} })),
    groups: [{ id: "g", name: "My group", people: members, types: standardTypes, admins: [] }],
    workouts: [],
  };
  const sent: string[] = [];
  const online = { onLine: true };
  vi.stubGlobal("navigator", online);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push(String((init.body as FormData).get("data")));
    const response = await mutate(new Request("https://example.test" + url, init), "g",
      init.method === "PATCH" ? "edit" : "save", init.method === "PATCH" ? draft.id : undefined);
    if (!response.ok || sent.length > 1) return response;
    return status === "broken" ? new Response("{") : Response.json({ error: "invalid" }, { status });
  });
  vi.mocked(saveWorkout).mockImplementationOnce(client.saveWorkout).mockImplementationOnce(client.saveWorkout);
  try {
    render("en", draft).picker.choose("gym");
    await vi.waitFor(() => expect(render("en", draft).html).toContain("We couldn’t confirm the save."));
    expect(state.workouts).toHaveLength(1);
    const failed = render("en", draft);
    expect(failed.html).toMatch(/inert="".*<textarea/);
    failed.picker.update({ ...failed.picker.draft, note: "Changed" });
    expect(render("en", draft).picker.draft.note).toBe("First");
    failed.button("Back").onClick!();
    hooks.values = [];
    const resume = () => render("en", onBack.mock.calls[0][0]);
    expect(resume().html).toContain("inert=");
    online.onLine = false;
    await resume().button("Try again").onClick!();
    expect(resume().html).toContain("inert=");
    expect(sent).toHaveLength(1);
    online.onLine = true;
    await resume().button("Try again").onClick!();
    expect(sent).toEqual([sent[0], sent[0]]);
    expect(state.workouts).toHaveLength(1);
    const saved = onSaved.mock.calls[0][0];
    expect(saved.notes[0].text).toBe("First");
    hooks.values = [];
    const edit = () => render("en", undefined, [saved], saved);
    expect(edit().html).not.toContain("inert=");
    edit().picker.update({ ...edit().picker.draft, note: "Changed" });
    vi.mocked(editWorkout).mockImplementationOnce(client.editWorkout);
    await edit().button("Save").onClick!();
    expect(state.workouts).toHaveLength(1);
    expect(state.workouts[0].notes[0].text).toBe("Changed");
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([400, 413, 422, "offline"] as const)("a confirmed refusal (%s) leaves the new workout editable", async status => {
  const draft = { id: "new", people: ["Me"], type: "gym", note: "Keep", photo: null, once: false };
  vi.stubGlobal("navigator", { onLine: status !== "offline" });
  if (status !== "offline") {
    const response = status === 413 ? new Response(null, { status }) : Response.json({ error: "invalid" }, { status });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    const client = await vi.importActual<typeof import("@/lib/client/workouts")>("@/lib/client/workouts");
    vi.mocked(saveWorkout).mockImplementationOnce(client.saveWorkout);
  }
  try {
    render("en", draft).picker.choose("gym");
    const message = status === 413 ? "Photo exceeds 4 MB" : "Couldn’t save";
    await vi.waitFor(() => expect(render("en", draft).html).toContain(message));
    if (status === "offline") expect(saveWorkout).not.toHaveBeenCalled();
    expect(onDraft.mock.lastCall?.[0].attempt).toBeUndefined();
    const failed = render("en", draft);
    expect(failed.html).not.toContain("inert=");
    failed.button("Ana").onClick!();
    expect(render("en", draft).picker.draft.people).toContain("Ana");
    expect(render("en", draft).html).not.toContain(message);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a confirmed edit failure unlocks corrections", async () => {
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError("invalid"));
  await render().button("Save").onClick!();
  const failed = render();
  expect(failed.html).not.toContain("inert=");
  expect(failed.html).toContain("Couldn’t save");
  failed.button("Bea").onClick!();
  expect(render().button("Save")).toBeDefined();
});

test("a refused join keeps its question and unlocks the fields", async () => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const draft = { id: "new", people: ["Me"], type: "gym", note: "My note", photo: new Blob(), once: false };
  const target = { ...post, mine: false };
  try {
    vi.mocked(joinWorkout).mockRejectedValueOnce(new RequestError("invalid")).mockResolvedValueOnce(target);
    await render("en", draft, [target]).button("Yes, add my photo").onClick!();
    const failed = render("en", draft, [target]);
    expect(failed.html).not.toContain("inert=");
    expect(failed.html).toContain("My note");
    expect(failed.html).toContain("Same workout?");
    expect(onDraft.mock.lastCall?.[0].attempt).toBeUndefined();
    await failed.button("Yes, add my photo").onClick!();
    expect(vi.mocked(joinWorkout).mock.calls[1]).toEqual(vi.mocked(joinWorkout).mock.calls[0]);
    expect(onSaved).toHaveBeenCalledWith(target, draft.photo);
  } finally {
    vi.useRealTimers();
  }
});

test.each(["network", "failed"])("joining after %s retries the same target and only refreshes an attached photo", async code => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const draft = { id: "new", people: ["Me"], type: "gym", note: "My note", photo: new Blob(["photo"]), once: true };
  const target = { ...post, mine: false };
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  try {
    vi.mocked(joinWorkout).mockRejectedValueOnce(new RequestError(code))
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

test("being signed out on a retry keeps the unconfirmed join locked to its target", async () => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const draft = { id: "new", people: ["Me"], type: "gym", note: "My note", photo: new Blob(["photo"]), once: false };
  const target = { ...post, mine: false };
  try {
    vi.mocked(joinWorkout).mockRejectedValueOnce(new RequestError("failed"))
      .mockRejectedValueOnce(new RequestError("signed_out"));
    await render("en", draft, [target]).button("Yes, add my photo").onClick!();
    await render("en", draft, [target]).button("Try again").onClick!();
    const html = render("en", draft, [target]).html;
    expect(html).toContain("inert=");
    await render("en", draft, [target]).button("Try again").onClick!();
    expect(joinWorkout).toHaveBeenCalledTimes(3);
    expect(joinWorkout).toHaveBeenLastCalledWith("g", post.id, draft.photo, false, draft.note, "Me", post.date, draft.id);
    expect(saveWorkout).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

test("a 504 join survives reload without storing or resending the one-time photo", async () => {
  const target = { ...post, mine: false };
  const draft = { id: "new", people: ["Me"], type: "gym", note: "My note", photo: new Blob(["photo"]), once: true };
  const data = new Map<string, string>();
  const key = "entrenos:draft:test";
  vi.stubGlobal("sessionStorage", {
    get length() { return data.size; }, key: (i: number) => [...data.keys()][i],
    getItem: (id: string) => data.get(id), setItem: (id: string, value: string) => data.set(id, value),
    removeItem: (id: string) => data.delete(id),
  });
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const client = await vi.importActual<typeof import("@/lib/client/workouts")>("@/lib/client/workouts");
  vi.mocked(joinWorkout).mockImplementationOnce(client.joinWorkout);
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 504 })).mockResolvedValueOnce(new Response());
  vi.stubGlobal("fetch", fetch);
  try {
    await render("en", draft, [target]).button("Yes, add my photo").onClick!();
    const failed = render("en", draft, [target]);
    expect(failed.button("No, another one").disabled).toBe(true);
    failed.button("Back").onClick!();
    storeDraft(key, onBack.mock.calls[0][0]);
    hooks.values = [];
    const restored = readDraft(key)!;
    expect(restored.photo).toBeNull();
    const reopened = render("en", restored, [target]);
    expect(reopened.html).toContain("inert=");
    expect(reopened.button("No, another one").disabled).toBe(true);
    const check = reopened.button("Try again").onClick!();
    await vi.advanceTimersByTimeAsync(10);
    await check;
    expect(refresh).toHaveBeenCalledOnce();
    const saved = { ...target, photos: [{ ...post.photos[0], by: "Me" }] };
    await render("en", restored, [saved]).button("View saved workout").onClick!();
    expect(onSaved).toHaveBeenCalledWith(saved, null);
    expect(joinWorkout).toHaveBeenCalledOnce();
    expect(saveWorkout).not.toHaveBeenCalled();
  } finally {
    clearDrafts();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

test("an offline join leaves the original draft editable without recording an attempt", async () => {
  const draft = { id: "request", type: "gym", people: ["Me"], note: "Keep", photo: new Blob(), once: true };
  const posts = [{ ...post, mine: false }];
  vi.stubGlobal("navigator", { onLine: false });
  try {
    await render("en", draft, posts).button("Yes, add my photo").onClick!();
    expect(joinWorkout).not.toHaveBeenCalled();
    expect(onDraft).not.toHaveBeenCalled();
    const failed = render("en", draft, posts);
    expect(failed.html).not.toContain("inert=");
    failed.button("Back").onClick!();
    expect(onBack).toHaveBeenCalledWith(draft);
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([true, false])("a join interrupted while sending restores its target, arrived=%s", async arrived => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T12:00:00Z"));
  const target = { ...post, mine: false };
  const draft = { id: "request", type: "gym", people: ["Me"], note: "Keep", photo: new Blob(["photo"]), once: false };
  const saved = { ...target, photos: [{ ...post.photos[0], by: "Me", once: false }] };
  const pending = Promise.withResolvers<Post>();
  vi.mocked(joinWorkout).mockReturnValueOnce(pending.promise);
  try {
    const sending = render("en", draft, [target]).button("Yes, add my photo").onClick!();
    expect(onDraft).toHaveBeenCalledBefore(vi.mocked(joinWorkout));
    const stored = onDraft.mock.lastCall![0];
    expect(stored.attempt).toEqual({ target: target.id, date: target.date });
    hooks.values = [];
    const resumed = render("en", stored, [arrived ? saved : target]);
    expect(resumed.button("No, another one").disabled).toBe(true);
    if (arrived) {
      await resumed.button("View saved workout").onClick!();
      expect(joinWorkout).toHaveBeenCalledOnce();
    } else {
      vi.mocked(joinWorkout).mockResolvedValueOnce(saved);
      await resumed.button("Try again").onClick!();
      expect(vi.mocked(joinWorkout).mock.calls[1]).toEqual(vi.mocked(joinWorkout).mock.calls[0]);
    }
    expect(onSaved).toHaveBeenCalledWith(saved, null);
    expect(saveWorkout).not.toHaveBeenCalled();
    pending.resolve(saved);
    await sending;
  } finally {
    vi.useRealTimers();
  }
});

test("a missing private join photo can only be picked again after fresh posts confirm it is absent", async () => {
  const target = { ...post, mine: false };
  const posts = [target];
  const draft = { id: "request", type: "gym", people: ["Me"], note: "Keep", photo: null, once: true,
    attempt: { target: target.id, date: target.date, missingPhoto: true } };
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(new Response());
  vi.stubGlobal("fetch", fetch);
  try {
    await render("en", draft, posts).button("Try again").onClick!();
    expect(refresh).not.toHaveBeenCalled();
    const failed = render("en", draft, posts);
    expect(failed.html).toContain("inert=");
    expect(failed.html).not.toContain("Choose the photo again.");
    expect(failed.button("Choose a photo")).toBeUndefined();
    await failed.button("Try again").onClick!();
    expect(refresh).toHaveBeenCalledOnce();
    expect(render("en", draft, posts).button("Choose a photo")).toBeUndefined();
    const fresh = [target];
    const choose = render("en", draft, fresh);
    expect(choose.html).toContain("Choose the photo again.");
    expect(choose.button("Choose a photo")).toBeDefined();
    expect(choose.button("No, another one").disabled).toBe(true);
    const file = new File(["replacement"], "photo.jpg");
    await choose.select(file);
    const saved = { ...target, photos: [{ ...post.photos[0], by: "Me" }] };
    vi.mocked(joinWorkout).mockResolvedValueOnce(saved);
    await render("en", draft, fresh).button("Try again").onClick!();
    expect(joinWorkout).toHaveBeenCalledExactlyOnceWith("g", target.id, file, true, "Keep", "Me", target.date, draft.id);
    expect(saveWorkout).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a missing private photo for a new workout can be replaced immediately without changing the id or text", async () => {
  const draft = { id: "request", type: "gym", people: ["Me"], note: "Keep", photo: null, once: true,
    attempt: { missingPhoto: true } };
  const form = render("en", draft);
  expect(form.html).toContain("Choose the photo again.");
  expect(form.html).toMatch(/Change photo.*inert="".*<textarea/);
  const file = new File(["replacement"], "photo.jpg");
  await form.select(file);
  vi.mocked(saveWorkout).mockResolvedValueOnce(post);
  await render("en", draft).button("Try again").onClick!();
  expect(saveWorkout).toHaveBeenCalledExactlyOnceWith("g", {
    id: draft.id, type: "gym", people: ["Me"], note: "Keep", photo: file, once: true, owner: "Me",
  });
  expect(refresh).not.toHaveBeenCalled();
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
  expect(html).toContain("Close");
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

test.each(["en", "es"] as const)("a deleted workout keeps selectable draft text until Close (%s)", async language => {
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError("unavailable"));
  const { picker } = render(language);
  picker.update({ ...picker.draft, note: "My draft" });
  await render(language).button(language === "en" ? "Save" : "Guardar").onClick!();
  const { html, dismiss } = render(language);
  expect(dismiss).toBe(onDeleted);
  expect(html).toMatch(/<textarea[^>]*readOnly=""[^>]*>My draft<\/textarea>/i);
  expect(html).not.toContain("disabled");
  expect(html.match(/<button/g)).toHaveLength(2);
  expect(html).toContain("lucide-x");
  expect(html).toContain(language === "en" ? "Close" : "Cerrar");
  expect(html).toContain(language === "en" ? "This workout no longer exists." : "Este entreno ya no existe.");
  expect(onSaved).not.toHaveBeenCalled();
});

async function twoWindows(privatePhoto = false) {
  const client = await vi.importActual<typeof import("@/lib/client/workouts")>("@/lib/client/workouts");
  const original = { ...post, notes: [{ by: "Me", text: "Original" }] };
  if (privatePhoto) original.photos = [{ ...post.photos[0], by: "Me" }];
  state = {
    people: members.map(person => ({ ...person, email: "me@example.test", language: null, theme: null, messages: {} })),
    groups: [{ id: "g", name: "My group", people: members, types: standardTypes, admins: [] }],
    workouts: [{ ...original, createdBy: "Me", shares: [{ group: "g", by: "Me" }],
      notes: [...original.notes, { by: "Ana", text: "Someone else's private note" }] }],
  };
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    mutate(new Request("https://example.test" + url, init), "g", "edit", "w"));
  vi.mocked(editWorkout).mockImplementation(client.editWorkout);
  onTestFinished(() => {
    vi.unstubAllGlobals();
    vi.mocked(editWorkout).mockReset();
  });
  const form = (language: "en" | "es" = "en") => render(language, undefined, [original], original);
  const write = (note: string, expectedNote?: string) => client.editWorkout("g", "w", { note, expectedNote }, "Me");
  return { form, write };
}

test("concurrent edits compare the author's note inside the write and allow an identical retry", async () => {
  const { write } = await twoWindows();
  const results = await Promise.allSettled([write("First", "Original"), write("Second", "Original")]);
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  const saved = state.workouts[0].notes.find(n => n.by === "Me")!.text;
  const failed = results.find(r => r.status === "rejected")!;
  expect(failed.reason).toMatchObject({ code: "note_changed", savedNote: saved });
  const retry = await write(saved, "Original");
  expect(retry?.notes).toEqual([{ by: "Me", text: saved }]);
  expect((await write("Old client"))?.notes[0].text).toBe("Old client");
});

test("Save my text compares against the version shown, including another change while choosing", async () => {
  const { form, write } = await twoWindows();
  form().picker.update({ ...form().picker.draft, note: "My draft", type: "otro" });
  await write("Other window");
  await form().button("Save").onClick!();
  expect(state.workouts[0].type).toBe("gym");
  expect(form().html).toContain("The text changed in another window.");
  expect(form().html).toMatch(/Your text.*My draft.*Saved text.*Other window/);
  expect(form().html.match(/<dialog/g)).toHaveLength(1);
  expect(form().html).not.toContain("private note");
  await write("Third version");
  await form().button("Save my text").onClick!();
  expect(form().html).toContain("Third version");
  expect(onSaved).not.toHaveBeenCalled();
  await form().button("Save my text").onClick!();
  expect(onSaved).toHaveBeenCalledOnce();
  expect(state.workouts[0].type).toBe("otro");
  expect(state.workouts[0].notes.find(n => n.by === "Me")?.text).toBe("My draft");
});

test("using the saved text accepts its deletion and keeps unrelated edits", async () => {
  const { form, write } = await twoWindows();
  form().picker.update({ ...form().picker.draft, note: "My draft", type: "otro" });
  await write("");
  await form().button("Save").onClick!();
  expect(form("es").html).toContain("El texto cambió en otra ventana.");
  expect(form("es").html).toContain("Guardar mi texto");
  expect(form("es").html).toMatch(/Texto guardado.*Sin texto/);
  expect(form().html).toMatch(/Saved text.*No text/);
  form("es").button("Usar texto guardado").onClick!();
  expect(form().picker.draft).toMatchObject({ note: "", type: "otro" });
  await write("Latest");
  await form().button("Save").onClick!();
  expect(onSaved).toHaveBeenCalledOnce();
  expect(state.workouts[0].notes.find(n => n.by === "Me")?.text).toBe("Latest");
  expect(state.workouts[0].type).toBe("otro");
});

test("a conflict returns only the signed-in author's text, never another person's one-time note", async () => {
  await twoWindows();
  const body = new FormData();
  body.set("data", JSON.stringify({ by: "Ana", note: "Mine", expectedNote: "Older" }));
  const request = () => new Request("https://example.test/", { method: "PATCH", body });
  const conflict = await mutate(request(), "g", "edit", "w");
  expect(conflict.status).toBe(409);
  expect(await conflict.json()).toEqual({ error: "note_changed", savedNote: "Original" });
  const switched = request();
  switched.headers.set("X-Author", "Ana");
  const denied = await mutate(switched, "g", "edit", "w");
  expect(denied.status).toBe(401);
  expect(await denied.json()).toEqual({ error: "signed_out" });
});

test("changing only the type leaves another window's new note untouched", async () => {
  const { form, write } = await twoWindows();
  form().picker.update({ ...form().picker.draft, type: "otro" });
  await write("Latest");
  await form().button("Save").onClick!();
  expect(onSaved).toHaveBeenCalledOnce();
  expect(state.workouts[0].notes.find(n => n.by === "Me")?.text).toBe("Latest");
  expect(state.workouts[0].type).toBe("otro");
});

async function deletionConflict() {
  const { form, write } = await twoWindows(true);
  form().picker.update({ ...form().picker.draft, note: "My draft" });
  form().button("Remove photo").onClick!();
  form().button("Save").onClick!();
  await write("Other window");
  await form().question.onConfirm();
  return { form, write };
}

test("only an explicit second delete can remove a private photo and both texts", async () => {
  const { form } = await deletionConflict();
  const view = form();
  expect(view.html).toContain("Delete photo and text?");
  expect(view.html).toContain("The text changed in another window. Continuing will delete the photo and both versions of the text.");
  expect(view.html).toMatch(/Saved text.*Other window.*data-kind="quiet".*>Cancel<.*data-kind="danger".*>Delete photo and text</);
  expect(view.html).not.toMatch(/Save my text|Use saved text|Caption removed|<img|data-kind="primary"/);
  expect(form("es").html).toContain("¿Borrar foto y texto?");
  expect(form("es").html).toContain("El texto cambió en otra ventana. Si seguís, se borrarán la foto y las dos versiones del texto.");
  expect(view.dismiss).toBe(view.button("Cancel").onClick);
  view.button("Cancel").onClick!();
  expect(form().picker.draft.note).toBe("My draft");
  expect(form().button("Remove photo")).toBeDefined();
  expect(editWorkout).toHaveBeenCalledOnce();
  expect(deletePhoto).not.toHaveBeenCalled();
  expect(state.workouts[0].photos).toHaveLength(1);
  expect(state.workouts[0].notes.find(n => n.by === "Me")?.text).toBe("Other window");
});

test.each(["Newer", ""])("a further change to '%s' requires another deliberate deletion", async text => {
  const { form, write } = await deletionConflict();
  await write(text);
  await form().button("Delete photo and text").onClick!();
  expect(form().html).toContain("Delete photo and text?");
  expect(form().html).not.toContain("Other window");
  if (!text) {
    expect(form().html).toMatch(/Saved text.*No text/);
    expect(form("es").html).toMatch(/Texto guardado.*Sin texto/);
  }
  expect(deletePhoto).not.toHaveBeenCalled();
  expect(state.workouts[0].photos).toHaveLength(1);
  expect(onSaved).not.toHaveBeenCalled();
  const remove = form().button("Delete photo and text").onClick!;
  await Promise.all([remove(), remove()]);
  expect(editWorkout).toHaveBeenCalledTimes(3);
  expect(deletePhoto).toHaveBeenCalledExactlyOnceWith("photos/photo.jpg");
  expect(vi.mocked(editWorkout).mock.lastCall![2]).toMatchObject({ expectedNote: text, note: "", photo: null });
  expect(state.workouts[0].photos).toHaveLength(0);
  expect(state.workouts[0].notes.some(n => n.by === "Me")).toBe(false);
  expect(onSaved).toHaveBeenCalledOnce();
});

test("an empty draft offers deletion of text only, never Save my text", async () => {
  const { form, write } = await twoWindows();
  form().picker.update({ ...form().picker.draft, note: "" });
  await write("Other window");
  await form().button("Save").onClick!();
  expect(form().html).toMatch(/Your text.*No text.*Saved text.*Other window/);
  expect(form("es").html).toMatch(/Tu texto.*Sin texto.*Texto guardado.*Other window/);
  expect(form().html).not.toMatch(/Save my text|data-kind="primary"/);
  form().button("Use saved text").onClick!();
  expect(form().picker.draft.note).toBe("Other window");
  expect(editWorkout).toHaveBeenCalledOnce();
  expect(deletePhoto).not.toHaveBeenCalled();
});

test("a pending public photo removal is explicit even when saving new text", async () => {
  const { form, write } = await twoWindows(true);
  state.workouts[0].photos[0].once = false;
  form().picker.update({ ...form().picker.draft, note: "My draft" });
  form().button("Remove photo").onClick!();
  await write("Other window");
  await form().button("Save").onClick!();
  const view = form();
  expect(view.html).toMatch(/data-kind="quiet"[^>]*>Cancel<.*data-kind="danger"[^>]*>Delete photo and save my text</);
  expect(form("es").html).toMatch(/Cancelar<.*Borrar foto y guardar mi texto</);
  expect(view.html).not.toMatch(/Use saved text|Save my text/);
  expect(view.button("Cancel").ref).toBeDefined();
  expect(view.dismiss).toBe(view.button("Cancel").onClick);
  view.button("Cancel").onClick!();
  expect(form().picker.draft.note).toBe("My draft");
  expect(form().button("Remove photo")).toBeDefined();
  expect(editWorkout).toHaveBeenCalledOnce();
  expect(state.workouts[0].notes.find(n => n.by === "Me")?.text).toBe("Other window");
  expect(state.workouts[0].photos).toHaveLength(1);
  expect(deletePhoto).not.toHaveBeenCalled();
});

test("dismissing the comparison keeps the draft and does not accept the competing version", async () => {
  const { form, write } = await twoWindows();
  form().picker.update({ ...form().picker.draft, note: "Mine" });
  await write("Current");
  await form().button("Save").onClick!();
  form().dismiss();
  expect(form().picker.draft.note).toBe("Mine");
  expect(editWorkout).toHaveBeenCalledOnce();
  await form().button("Save").onClick!();
  expect(form().html).toMatch(/Your text.*Mine.*Saved text.*Current/);
  expect(onSaved).not.toHaveBeenCalled();
});

test.each([["es", "Ver más", "Ver menos"], ["en", "Show more", "Show less"]] as const)("only clipped versions expand in place in %s", (language, more, less) => {
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => { run(); return 1; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const inspect = vi.fn();
  function Preview() {
    const version = TextVersion({ label: "Saved", text: "Long text" });
    inspect(version);
    return version;
  }
  function show() {
    hooks.index = 0;
    return renderToStaticMarkup(<LanguageProvider language={language} theme={null}><Preview /></LanguageProvider>);
  }
  show();
  const node = { scrollHeight: 44, clientHeight: 44 };
  const cleanup = inspect.mock.lastCall![0].props.children[1].props.ref(node);
  resize();
  expect(show()).not.toContain("<button");
  node.scrollHeight = 200;
  resize();
  expect(show()).toContain('type="button"');
  expect(show()).toContain(more);
  const [heading, preview] = inspect.mock.lastCall![0].props.children;
  expect(preview.props.className).toBeTruthy();
  heading.props.children[1].props.onClick();
  cleanup();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(show()).toContain("<p>Long text</p>");
  expect(show()).toContain(less);
  expect(show()).toContain('aria-expanded="true"');
  const toggle = inspect.mock.lastCall![0].props.children[0].props.children[1];
  expect(toggle.type).toBe("button");
  expect(toggle.props.type).toBe("button");
  toggle.props.onClick();
  expect(show()).toContain('aria-expanded="false"');
  expect(show()).toContain(more);
  expect(inspect.mock.lastCall![0].props.children[1].props.className).toBe(preview.props.className);
  expect(editWorkout).not.toHaveBeenCalled();
  expect(onDeleted).not.toHaveBeenCalled();
  expect(onBack).not.toHaveBeenCalled();
});

test("the fade follows overflow, scrolling and collapsing a version", () => {
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const area = Object.assign(new EventTarget(), {
    children: [{}], scrollTop: 0, scrollHeight: 120, clientHeight: 120, toggleAttribute: vi.fn(),
  });
  const stop = watchVersions(area as unknown as HTMLDivElement);
  resize();
  expect(area.toggleAttribute).toHaveBeenLastCalledWith("data-more", false);
  area.scrollHeight = 320;
  resize();
  expect(area.toggleAttribute).toHaveBeenLastCalledWith("data-more", true);
  area.scrollTop = 200;
  area.dispatchEvent(new Event("scroll"));
  expect(area.toggleAttribute).toHaveBeenLastCalledWith("data-more", false);
  area.scrollTop = 0;
  area.dispatchEvent(new Event("scroll"));
  expect(area.toggleAttribute).toHaveBeenLastCalledWith("data-more", true);
  area.scrollHeight = 120;
  resize();
  expect(area.toggleAttribute).toHaveBeenLastCalledWith("data-more", false);
  stop!();
});
