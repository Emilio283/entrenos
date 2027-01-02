import { groups } from "./groups";
import { responses } from "./responses";
import { camera } from "./camera";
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

it("agrees with the people who already logged the workout", () => {
  const { tagged, logged } = camera.es;
  const pair = namesOf([{ name: "Vera Gil" }, { name: "Inés Mar" }], "es-UY");
  expect(tagged(pair, "Gym", 2)).toBe("Vera Gil e Inés Mar ya te sumaron a Gym hoy.");
  expect(logged(pair, "Gym", 2)).toBe("Vera Gil e Inés Mar ya registraron Gym hoy.");
  expect(tagged("Vera", "Gym", 1)).toBe("Vera ya te sumó a Gym hoy.");
  expect(logged("Vera", "Gym", 1)).toBe("Vera ya registró Gym hoy.");
});

it("describes a workout even when no other name is visible", () => {
  expect(camera.es.tagged("", "Gym", 0)).toBe("Ya te sumaron a Gym hoy.");
  expect(camera.en.tagged("", "Gym", 0)).toBe("You were added to Gym today.");
});

it("uses the singular for one new notification", () => {
  expect(responses.es.unread("1")).toBe("Notificaciones, 1 nueva");
  expect(responses.es.unread("2")).toBe("Notificaciones, 2 nuevas");
});

it("uses the approved empty bell and pending invitation wording", () => {
  expect(groups.es.noNotices).toBe("No tenés avisos nuevos.");
  expect(groups.en.noNotices).toBe("You have no new notifications.");
  expect(groups.es.message("Club")).toBe("Te invito a Club en Entrenos. Entrá con el correo que me pasaste.");
  expect(groups.en.message("Club")).toBe("Join Club on Entrenos. Sign in with the email address you gave me.");
});
