import { expect, it } from "vitest";
import { namesOf } from "./names";

const people = ["Ana", "Beto", "Clara", "Diego"].map(name => ({ name }));

it("lists two people and counts all companions for larger groups", () => {
  expect(namesOf([], "es-UY")).toBe("");
  expect(namesOf(people.slice(0, 1), "es-UY")).toBe("Ana");
  expect(namesOf(people.slice(0, 2), "es-UY")).toBe("Ana y Beto");
  expect(namesOf(people.slice(0, 3), "es-UY")).toBe("Ana y 2 más");
  expect(namesOf(people, "es-UY")).toBe("Ana y 3 más");
  expect(namesOf(people, "en-US")).toBe("Ana and 3 more");
  expect(namesOf(people.slice(1), "es-UY", "Vos")).toBe("Vos y 3 más");
});
