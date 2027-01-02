import { messageDraft } from "@/components/share/draft";
import { formatMessage } from "@/lib/domain/share";
import { expect, it } from "vitest";
import { description, remaining } from "./description";

it("counts the last 30 characters in whole graphemes", () => {
  const family = "👩‍👩‍👧‍👧";
  expect(remaining(family.repeat(219))).toBeUndefined();
  expect(remaining(family.repeat(220))).toBe(30);
  const full = family.repeat(248) + "e\u0301🇺🇾";
  expect(description(full + "extra")).toBe(full);
  expect(remaining(full)).toBe(0);
});

it("keeps three line breaks and turns extra pasted breaks into spaces", () => {
  expect(description("a\r\nb\rc\u2028d\u2029e\nf")).toBe("a\nb\nc\nd e f");
  expect(description(" uno\n\n dos ")).toBe(" uno\n\n dos ");
  expect(description("a".repeat(249) + "\r\nb")).toBe("a".repeat(249) + "\n");
});

it("keeps a complete four-line description in the message and leaves the group default alone", () => {
  const line = description("🧗🏽‍♀️".repeat(244) + "\na\nb\nc\nmore");
  const group = {
    id: "a", name: "A", sentence: "Ana", photo: undefined, list: "", once: false,
    line, fromNote: true, style: { line: "saved", photo: false, list: false },
  };
  const draft = messageDraft(group);
  expect(formatMessage(group, "link", draft)).toBe("Ana\n" + "🧗🏽‍♀️".repeat(244) + "\na\nb\nc\nlink");
  expect(draft).toMatchObject({ pinned: false, saved: "saved" });
  const empty = { ...draft, manual: true, line: "" };
  expect(messageDraft({ ...group, line: "changed" }, empty).line).toBe("");
  expect(group.style.line).toBe("saved");
});
