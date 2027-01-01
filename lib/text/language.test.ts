import { expect, test } from "vitest";
import { languageFor } from "./language";

test.each([
  ["es-UY", "es"],
  ["en-US,es;q=0.8", "es"],
  ["es;q=0,en", "en"],
  ["pt-BR", "en"],
  [null, "en"],
])("negotiates %s", (header, expected) => expect(languageFor(header)).toBe(expected));

test("the saved language wins", () => {
  expect(languageFor("es", "en")).toBe("en");
});
