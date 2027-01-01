import * as disclosure from "@/components/ui/disclosure";
import * as confirmation from "@/components/ui/confirmation";
import * as threads from "./use-thread";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { Responses } from "./responses";
import { LanguageProvider } from "@/components/language";
import { Comments, revealDeleteError } from "./comments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const me = { id: "a", name: "Ada", photo: null, joined: true };
const group = { id: "g", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };

test("comment markup is rendered as plain text", () => {
  const thread = { key: "test", data: undefined, failed: false, pending: false, write: async () => true };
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
  expect(render(false)).toMatch(/<div\b[^>]*aria-label=/);
  expect(render(true)).not.toMatch(/<div\b[^>]*aria-label=/);
  expect(render(false)).toContain("<input");
  expect(render(false)).toContain('data-full="true"');
  expect(render(true)).toContain('data-full="true"');
  expect(render(true)).not.toContain("<input");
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
  expect(inline).not.toContain('data-kind="choice"');
  expect(render(true).match(/data-kind="choice"/g)).toHaveLength(5);
});

test("cancel returns focus to the delete button and the list can take focus after removal", () => {
  const ask = vi.fn();
  const focus = vi.fn();
  const card = vi.spyOn(confirmation, "Confirmation").mockReturnValue(<div />);
  try {
    const thread = { key: "test", data: undefined, pending: false, write: async () => true };
    const note = { id: "n", by: me.id, text: "hello", at: "", replyTo: null };
    const html = renderToStaticMarkup(
      <GroupProvider group={group}>
        <Comments thread={thread} notes={[note]} full open question="n" ask={ask} show={vi.fn()}>{null}</Comments>
      </GroupProvider>
    );
    expect(html).toMatch(/<div[^>]+tabindex="-1"[^>]+aria-live="polite"/i);
    const props = card.mock.calls[0][0];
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
      read.mockReturnValue({ key: "p", data, failed: "delete", pending: false, retry: vi.fn(), write: async () => false });
      const html = renderToStaticMarkup(<GroupProvider group={group}><Responses post={post} /></GroupProvider>);
      expect(html.includes('role="alert"')).toBe(!data);
      expect(/Reintentar|Try again/.test(html)).toBe(!data);
    }
  } finally {
    read.mockRestore();
  }
});

test("one reaction glyph per kind and a separate, reserved button for the names", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const own = { by: me.id, kind: "heart" as const, at: "" };
  const heart = { ...own, by: "b" };
  const fire = { ...heart, kind: "fire" as const };
  const ownFire = { ...fire, by: me.id };
  const read = vi.spyOn(threads, "useThread");
  try {
    for (const reactions of [[], [own], [heart], [own, heart], [own, fire], [fire], [ownFire], [heart, ownFire], [fire, ownFire]]) {
      read.mockReturnValue({ key: "p", data: { count: 0, comments: [], reactions },
        failed: undefined, pending: false, retry: vi.fn(), write: async () => true });
      for (const full of [false, true]) {
        const html = renderToStaticMarkup(<GroupProvider group={group}><Responses post={post} full={full} /></GroupProvider>);
        const row = html.split('role="status"')[0];
        const mine = reactions.find(r => r.by === me.id);
        const hearts = (full || !!mine) && reactions.some(r => r.kind === "heart");
        expect(row.match(/❤️/gu) ?? []).toHaveLength(Number(hearts));
        expect(row.match(/🔥/gu) ?? []).toHaveLength(Number(reactions.some(r => r.kind === "fire")));
        expect(row.includes("lucide-heart")).toBe(!full && !mine);
        const total = row.match(/<button[^>]*aria-controls=[^>]*>[^<]*<b>\d+<\/b><\/button>/)?.[0];
        expect(total).toContain('<b>' + reactions.length + '</b>');
        expect(total).toMatch(/aria-label="(Ver reacciones|View reactions), \d+"/);
        expect(total?.includes("disabled")).toBe(!reactions.length);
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
    key: "p", data: undefined, failed: "read", pending: false, retry: vi.fn(), write: async () => false,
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
