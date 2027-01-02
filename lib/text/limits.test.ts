import { expect, test } from "vitest";
import { createGroup, savePreferences } from "../domain/groups";
import { initial, limitLine, limitName } from "./limits";

test("preferences accept the same 280 complete graphemes as the share editor", () => {
  const email = "ana@example.test";
  const state = createGroup({ people: [], groups: [], workouts: [] }, email, "Club", "g", "ana");
  const line = "👩🏽‍💻".repeat(280);
  expect(limitLine(line + "!")).toBe(line);
  expect(savePreferences(state, email, { group: "g", line }).people[0].messages.g.line).toBe(line);
  expect(() => savePreferences(state, email, { group: "g", line: line + "!" })).toThrow("invalid");
});

test("suggested names keep whole characters within the 40 unit field", () => {
  expect(limitName("a".repeat(39) + "🏃")).toBe("a".repeat(39));
  expect(limitName("a".repeat(38) + "🏃!")).toBe("a".repeat(38) + "🏃");
  expect(limitName("a".repeat(38) + "👩🏽‍💻")).toBe("a".repeat(38));
});

test("initials preserve emoji modifiers and joined characters", () => {
  expect(initial("👩🏽‍💻Ana")).toBe("👩🏽‍💻");
});
