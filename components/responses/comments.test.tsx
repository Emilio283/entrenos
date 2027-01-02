import type { Kind } from "@/lib/domain/responses";
import * as disclosure from "@/components/ui/disclosure";
import * as confirmation from "@/components/ui/confirmation";
import * as threads from "./use-thread";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { markConsumed } from "@/components/news/consumed";
import { GroupProvider } from "@/components/group/context";
import { Responses } from "./responses";
import { LanguageProvider } from "@/components/language";
import { Comments, Denied, commentOffset, glide, keepField, measureSendError, revealDeleteError, scrollToComment } from "./comments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const me = { id: "a", name: "Ada", photo: null, joined: true };
const group = { id: "g", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };

test("comment markup is rendered as plain text", () => {
  const thread = { key: "test", data: undefined, failed: false, denied: undefined, pending: false, write: async () => true };
  const note = { id: "n", by: me.id, text: "<em>hello</em>", at: "", replyTo: null };
  const html = renderToStaticMarkup(
    <GroupProvider group={group}>
      <Comments thread={thread} notes={[note]} open ask={vi.fn()} show={() => { }}>{null}</Comments>
    </GroupProvider>
  );
  expect(html).toContain("&lt;em&gt;hello&lt;/em&gt;");
});

test("the first frame reserves the full response slot and keeps private posts locked", () => {
  const render = (once: boolean) => renderToStaticMarkup(
    <GroupProvider group={group}>
      <Responses full target="" post={{
        id: "p", people: ["b"], mine: false, type: "gym", date: "", createdAt: "", notes: [],
        photos: [{ id: "f", by: "b", once, opened: false, seenBy: [] }],
      }} />
    </GroupProvider>
  );
  expect(render(false)).toContain('data-thread=""');
  expect(render(false)).toMatch(/<div\b[^>]*aria-label=/);
  expect(render(true)).not.toMatch(/<div\b[^>]*aria-label=/);
  expect(render(false)).toContain("<input");
  expect(render(false)).toContain('data-full="true"');
  expect(render(true)).toContain('data-full="true"');
  expect(render(true)).not.toContain("<input");
});

test("the open viewer keeps the count beside the photo button without adding another control", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const reactions = (["heart", "fire", "clap"] as const).flatMap(kind =>
    Array.from({ length: 12 }, (_, i) => ({ kind, by: kind + i, at: "" })));
  const read = vi.spyOn(threads, "useThread").mockReturnValue({
    key: "p", data: { count: 99, reactions, comments: [] }, failed: undefined, denied: undefined,
    forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => false,
  });
  const render = (full: boolean, target?: string, covered?: "people" | "reactions") => renderToStaticMarkup(
    <GroupProvider group={group}><Responses post={post} full={full} target={target} 
      layer={covered ? { kind: covered, top: 0, toggle: vi.fn(), dismiss: vi.fn(), close: vi.fn() } : undefined} /></GroupProvider>
  );
  try {
    const open = render(true, "");
    expect(open.match(/<b>12<\/b>/g)).toHaveLength(3);
    expect(open).toMatch(/<span [^>]*role="img" aria-label="Comments, 99"><svg[^>]*lucide-message-circle.*?<b>99<\/b><\/span><button [^>]*aria-label="View photo"/);
    expect(open.match(/lucide-message-circle/g)).toHaveLength(1);
    for (const html of [render(true), render(false, ""), render(true, "", "people"), render(true, "", "reactions")]) {
      expect(html).toMatch(/<button [^>]*aria-label="Comments, 99"/);
      expect(html).not.toContain('aria-label="View photo"');
    }
    expect(render(true, "", "reactions")).toMatch(/aria-label="View reactions, 36" aria-expanded="true"/);
    expect(render(true, "", "people")).toMatch(/aria-label="View reactions, 36" aria-expanded="false"/);
  } finally {
    read.mockRestore();
  }
});

test("feed reserves a row while the thread loads", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const html = renderToStaticMarkup(<GroupProvider group={group}><Responses post={post} /></GroupProvider>);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain("lucide-heart");
  expect(html).toContain("lucide-message-circle");
});

test("comments expand in the feed and only the viewer includes the five reaction choices", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const render = (full: boolean) => renderToStaticMarkup(
    <GroupProvider group={group}><Responses post={post} full={full} target="" /></GroupProvider>
  );
  const panel = vi.spyOn(disclosure, "useDisclosure");
  const inline = render(false);
  const [active, , , , outsideEvent] = panel.mock.calls[0];
  panel.mockRestore();
  expect(active).toBe(true);
  expect(outsideEvent).toBe(false);
  expect(inline).toContain('aria-expanded="true"');
  expect(inline).toContain("<form");
  expect(inline).not.toContain("<dialog");
  expect(inline).not.toContain("data-thread");
  expect(inline).not.toContain('data-kind="choice"');
  expect(render(true).match(/data-kind="choice"/g)).toHaveLength(5);
});

test("cancel returns focus to the delete button and the list can take focus after removal", () => {
  const ask = vi.fn();
  const focus = vi.fn();
  const card = vi.spyOn(confirmation, "Confirmation").mockReturnValue(<div />);
  try {
    const thread = { key: "test", data: undefined, denied: undefined, pending: false, write: async () => true };
    const note = { id: "n", by: me.id, text: "hello", at: "", replyTo: null };
    const html = renderToStaticMarkup(
      <GroupProvider group={group}>
        <Comments thread={thread} notes={[note]} full open question="n" ask={ask} show={vi.fn()}>{null}</Comments>
      </GroupProvider>
    );
    expect(html).toMatch(/<div[^>]+tabindex="-1"[^>]+aria-live="polite"/i);
    const props = card.mock.calls[0][0];
    expect(props.failure).toContain("Couldn’t delete");
    Object.assign(props.returnFocus!, { current: { focus } });
    props.onCancel();
    expect(ask).toHaveBeenCalledWith();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  } finally {
    card.mockRestore();
  }
});

test("a failed delete leaves the error to its confirmation unless the thread needs a retry", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const read = vi.spyOn(threads, "useThread");
  try {
    for (const data of [{ count: 1, comments: [] }, undefined]) {
      read.mockReturnValue({ key: "p", data, failed: "delete", denied: undefined, forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => false });
      const html = renderToStaticMarkup(<GroupProvider group={group}><Responses post={post} /></GroupProvider>);
      expect(html.includes('role="alert"')).toBe(!data);
      expect(/Reintentar|Try again/.test(html)).toBe(!data);
      expect(html.includes("Couldn’t delete")).toBe(!data);
    }
  } finally {
    read.mockRestore();
  }
});

test("feed and viewer show at most three ranked kinds with an accessible total, and only the feed has a heart button", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const cases: [Kind | null, Kind[], string, string?][] = [
    [null, [], ""],
    ["heart", [], "❤️1"],
    [null, ["heart"], "1", "❤️1"],
    [null, ["fire"], "🔥1"],
    ["heart", ["heart", "heart"], "❤️3"],
    ["heart", ["clap", "fire", "fire"], "❤️1🔥2👏1"],
    ["fire", ["heart", "fire", "heart", "heart"], "🔥2❤️3"],
    [null, ["laugh", "clap", "fire", "clap", "fire", "fire"], "🔥3👏2", "🔥3👏2😂1"],
    ["laugh", ["heart", "clap", "fire", "clap", "fire", "fire", "strong"], "😂1🔥3👏2"],
    ["heart", [...Array(11).fill("heart"), ...Array(14).fill("fire"), ...Array(10).fill("clap")], "❤️12🔥14👏10"],
  ];
  const read = vi.spyOn(threads, "useThread");
  try {
    for (const [mine, others, expected, viewer = expected] of cases) {
      const reactions = others.map((kind, i) => ({ kind, by: String(i), at: "" }));
      if (mine) reactions.push({ kind: mine, by: me.id, at: "" });
      read.mockReturnValue({ key: "p", data: { count: 12, comments: [], reactions },
        failed: undefined, denied: undefined, forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => true });
      for (const full of [false, true]) {
        const html = renderToStaticMarkup(<GroupProvider group={group}><Responses post={post} full={full} /></GroupProvider>);
        const buttons = html.match(/<button[^>]*>.*?<\/button>/g)!;
        const names = buttons[full ? 0 : 1];
        expect(html.includes("lucide-heart")).toBe(!full && !mine);
        expect((full ? names : buttons[0] + names).replace(/<[^>]*>/g, "")).toBe(full ? viewer : expected);
        expect(names).toContain("aria-controls=");
        expect(names).toMatch(new RegExp('(Ver reacciones|View reactions), ' + reactions.length + '"'));
        expect(names.includes("disabled")).toBe(!reactions.length);
        if (!full) expect(names).toMatch(/<b class="[^"]+">\d*<\/b>/);
      }
    }
  } finally {
    read.mockRestore();
  }
});

test("a growing delete question reveals its error and buttons with reduced motion respected", () => {
  const scrollIntoView = vi.fn();
  const querySelector = vi.fn().mockReturnValue(null);
  const card = { scrollIntoView, querySelector } as unknown as HTMLElement;
  revealDeleteError(card);
  expect(scrollIntoView).not.toHaveBeenCalled();
  querySelector.mockReturnValue({});
  try {
    for (const matches of [true, false]) {
      vi.stubGlobal("matchMedia", () => ({ matches }));
      revealDeleteError(card);
      expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: matches ? "instant" : "smooth" });
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a failed read names comments in both languages", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const read = vi.spyOn(threads, "useThread").mockReturnValue({
    key: "p", data: undefined, failed: "read", denied: undefined, forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => false,
  });
  try {
    for (const language of ["es", "en"] as const) {
      const html = renderToStaticMarkup(
        <LanguageProvider language={language} theme={null}>
          <GroupProvider group={group}><Responses post={post} /></GroupProvider>
        </LanguageProvider>
      );
      expect(html).toContain(language === "es" ? "No pudimos cargar los comentarios." : "We couldn’t load the comments.");
    }
  } finally {
    read.mockRestore();
  }
});

test("holds the page back only while a vanished workout is named", () => {
  const html = renderToStaticMarkup(<Denied text="Este entreno ya no existe." gone />);
  expect(html).toBe('<p role="alert" data-draft="true">Este entreno ya no existe.</p>');
  expect(renderToStaticMarkup(<Denied text="No se pudo guardar." gone={false} />)).not.toContain("data-draft");
});

test("a late success leaves a newer draft in the same thread intact", async () => {
  let finish!: (ok: boolean) => void;
  const saved = new Promise<boolean>(resolve => { finish = resolve; });
  const thread = { key: "late", data: { count: 0 }, denied: undefined, pending: false, write: () => saved };
  function form() {
    let result!: React.JSX.Element;
    function Capture() {
      const content = Comments({ thread, notes: [], open: true, ask: vi.fn(), show: vi.fn(), children: null });
      result = content.props.children.at(-1);
      return null;
    }
    renderToStaticMarkup(<GroupProvider group={group}><Capture /></GroupProvider>);
    return result.props;
  }
  form().children[0].props.onChange({ target: { value: "First" } });
  form().onSubmit({ preventDefault: vi.fn() });
  form().children[0].props.onChange({ target: { value: "Second" } });
  finish(true);
  await saved;
  expect(form().children[0].props.value).toBe("Second");
});

test("a stale reply retries as a comment with the same id and all the typed text", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ count: 1 }));
  vi.stubGlobal("fetch", fetch);
  try {
    const note = { id: "n", text: "@Ada I’m on my way" };
    const reply = { ...note, replyTo: "a" };
    expect((await threads.writeResponse("/comments", "POST", reply)).ok).toBe(true);
    expect(fetch.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([reply, note]);
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([true, false])("after posting in the viewer, focus follows desktop=%s", async desktop => {
  const field = { focus: vi.fn(), blur: vi.fn() };
  const thread = { key: "focus-" + desktop, data: { count: 0, comments: [] }, denied: undefined, pending: false, write: vi.fn(async () => true) };
  let submit: () => void;
  function Form() {
    const view = Comments({ thread, notes: [], full: true, open: true, ask: vi.fn(), show: vi.fn(), children: null });
    const form = view.props.children.at(-1);
    const input = form.props.children[0].props;
    input.ref.current = field;
    if (!input.value) input.onChange({ target: { value: "Hello" } });
    submit = () => form.props.onSubmit({ preventDefault: vi.fn() });
    return null;
  }
  vi.stubGlobal("window", { matchMedia: () => ({ matches: desktop }) });
  try {
    renderToStaticMarkup(<GroupProvider group={group}><Form /></GroupProvider>);
    submit!();
    await vi.waitFor(() => expect(desktop ? field.focus : field.blur).toHaveBeenCalledOnce());
    expect(desktop ? field.blur : field.focus).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a refused reply is never retried as an ordinary comment after losing access", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
  vi.stubGlobal("fetch", fetch);
  try {
    const reply = { id: "n", text: "@Ada hello", replyTo: "a" };
    expect((await threads.writeResponse("/comments", "POST", reply)).status).toBe(403);
    expect(fetch).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([true, false])("pressing in the list keeps the field's focus only for buttons: %s", button => {
  const preventDefault = vi.fn();
  keepField({ target: { closest: () => button ? {} : null } as unknown as EventTarget, preventDefault });
  expect(preventDefault).toHaveBeenCalledTimes(button ? 1 : 0);
});

test.each([
  ["en", "comment", "Couldn’t save. Check your connection and try again."],
  ["en", "offline", "You’re offline. Try again."],
  ["es", "offline", "Sin conexión. Probá de nuevo."],
] as const)("failed sends appear once directly above the comment field (%s, %s)", (language, failed, message) => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const read = vi.spyOn(threads, "useThread").mockReturnValue({
    key: "p", data: { count: 0, comments: [] }, failed, denied: undefined,
    forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => false,
  });
  try {
    for (const full of [false, true]) {
      const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
        <GroupProvider group={group}><Responses post={post} full={full} target="" /></GroupProvider>
      </LanguageProvider>);
      expect(html.split(message)).toHaveLength(2);
      expect(html).not.toContain("data-reserve");
      expect(html).toMatch(/role="alert">[^<]+<\/div>(?:<\/div>)?<form/);
    }
  } finally {
    read.mockRestore();
  }
});

test.each(["edit", "retry"])("typing adds no error row and %s clears a failed send", action => {
  const thread = {
    key: "first-letter-" + action, data: { count: 0, comments: [] }, denied: undefined,
    pending: false, forget: vi.fn(), write: vi.fn(async () => false),
  };
  let failed = false;
  let submit!: () => void;
  let type!: (value: string) => void;
  function Form() {
    const view = Comments({ thread, notes: [], open: true, sendError: failed ? "Couldn’t save" : undefined, ask: vi.fn(), show: vi.fn(), children: null });
    const form = view.props.children.at(-1);
    const input = form.props.children[0].props;
    type = value => input.onChange({ target: { value } });
    submit = () => form.props.onSubmit({ preventDefault: vi.fn() });
    if (!input.value) type("X");
    return view;
  }
  const render = () => renderToStaticMarkup(<GroupProvider group={group}><Form /></GroupProvider>);
  const typed = render();
  expect(typed).toContain('value="X"');
  expect(typed).not.toContain('role="alert"');
  failed = true;
  expect(render()).toContain("Couldn’t save");
  if (action === "edit") type("XY");
  else submit();
  expect(thread.forget).toHaveBeenCalledOnce();
});

test("seeks a linked comment once and follows an own send", () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({ id: String(i), scrollIntoView: vi.fn() }));
  const list = { children: rows, lastElementChild: rows.at(-1) } as unknown as HTMLElement;
  expect(scrollToComment(list, "")).toBeUndefined();
  expect(rows.some(row => row.scrollIntoView.mock.calls.length)).toBe(false);
  const waiting = scrollToComment({ children: [] as unknown as HTMLCollection, lastElementChild: null }, "20");
  const done = scrollToComment(list, waiting);
  scrollToComment(list, done);
  expect(rows[20].scrollIntoView).toHaveBeenCalledOnce();
  scrollToComment(list, "last");
  expect(rows[59].scrollIntoView).toHaveBeenCalledOnce();
});

test("reveals the empty line, a single row or two full rows including the caption gap", () => {
  const view = { top: 100, bottom: 600 };
  const first = { top: 640, bottom: 712 };
  const second = { top: 712, bottom: 804 };
  expect(commentOffset(view, { top: 600, bottom: 646 })).toBe(46);
  expect(commentOffset(view, first)).toBe(112);
  expect(commentOffset(view, first, second)).toBe(204);
  expect(commentOffset({ top: 500, bottom: 600 }, first, second)).toBe(112);
  expect(commentOffset({ top: 550, bottom: 600 }, first, second)).toBe(90);
});

test("glides back from the current position, cancels on reversal and skips motion when reduced", () => {
  const done = vi.fn();
  const clock = { effect: { getComputedTiming: () => ({ progress: .5 }) }, cancel: vi.fn(), onfinish: null as (() => void) | null };
  const animate = vi.fn(() => clock);
  const scrollTo = vi.fn();
  const column = { scrollTop: 200, scrollTo, animate } as unknown as HTMLElement;
  let frame = () => {};
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => { frame = fn; return 1; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (name: string) => name === "--surface" ? ".24s" : "ease-out" }));
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  try {
    const cancel = glide(column, 0, done);
    expect(animate).toHaveBeenCalledWith(expect.anything(), { duration: 240, easing: "ease-out" });
    frame();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 100);
    cancel?.();
    expect(clock.cancel).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
    glide(column, 20, done);
    clock.onfinish?.();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 20);
    expect(done).toHaveBeenCalledOnce();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    glide(column, 0, done);
    expect(animate).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    expect(done).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("the viewer gives up the measured height when the send error wraps and restores it on edit", () => {
  const style = { setProperty: vi.fn(), removeProperty: vi.fn() };
  const row = { offsetHeight: 19 };
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  try {
    const clear = measureSendError({ style } as unknown as HTMLElement, row as HTMLElement);
    expect(style.setProperty).toHaveBeenLastCalledWith("--send-error", "19px");
    row.offsetHeight = 38;
    resize();
    expect(style.setProperty).toHaveBeenLastCalledWith("--send-error", "38px");
    clear();
    expect(style.removeProperty).toHaveBeenCalledWith("--send-error");
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([["es", "Error al cargar", "Reintentar"], ["en", "Couldn’t load", "Retry"]] as const)(
  "viewer read failure replaces counts, keeping the five reactions and composer in place (%s)", (language, message, retry) => {
    const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
    const read = vi.spyOn(threads, "useThread");
    const render = () => renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
      <GroupProvider group={group}><Responses full post={post} /></GroupProvider>
    </LanguageProvider>);
    try {
      const thread = { key: "p", denied: undefined, forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => false };
      read.mockReturnValue({ ...thread, data: undefined, failed: "read" });
      const failed = render();
      expect(failed).toContain(">" + message + "</div>");
      expect(failed).toContain(">" + retry + "</button>");
      expect(failed).toMatch(/data-read-error=""[^>]*><div[^>]*role="alert".*<button[^>]*data-kind="quiet".*<form.*<input/);
      expect(failed).not.toContain("lucide-message-circle");
      expect(failed.match(/data-kind="choice"[^>]*disabled=""/g)).toHaveLength(5);
      read.mockReturnValue({ ...thread, data: { count: 0, comments: [] }, failed: undefined });
      const recovered = render();
      expect(recovered).not.toContain("data-read-error");
      expect(recovered).toContain("lucide-message-circle");
      expect(recovered.match(/data-kind="choice"/g)).toHaveLength(5);
      expect(recovered).toContain("<input");
    } finally {
      read.mockRestore();
    }
  },
);

test.each([
  ["normal", { by: "b", once: false }, true],
  ["one-time, not opened", { by: "b", once: true }, false],
  ["one-time, opened in this session", { by: "b", once: true, id: "session" }, true],
  ["one-time, opened earlier", { by: "b", once: true, opened: true }, true],
  ["own one-time", { by: "a", once: true }, true],
] as const)("the row and field stand as they did online when reading fails: %s", (_, photo, field) => {
  markConsumed("a", "session");
  const read = vi.spyOn(threads, "useThread");
  const thread = { key: "p", denied: undefined, forget: vi.fn(), pending: false, retry: vi.fn(), write: async () => false };
  const post = {
    id: "p", people: ["b"], mine: false, type: "gym", date: "", createdAt: "", notes: [],
    photos: [{ id: "f", opened: false, seenBy: [], ...photo }],
  } as unknown as React.ComponentProps<typeof Responses>["post"];
  const parts = (html: string) => [html.includes("<form"), html.match(/data-kind="choice"/g)?.length ?? 0];
  const render = () => renderToStaticMarkup(<GroupProvider group={group}><Responses full post={post} /></GroupProvider>);
  try {
    read.mockReturnValue({ ...thread, data: { count: 0, ...(field && { comments: [], reactions: [] }) }, failed: undefined });
    const online = parts(render());
    read.mockReturnValue({ ...thread, data: undefined, failed: "read" });
    expect(parts(render())).toEqual(online);
    expect(online).toEqual(field ? [true, 5] : [false, 0]);
  } finally {
    read.mockRestore();
  }
});
