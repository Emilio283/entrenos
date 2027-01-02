import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { State } from "@/lib/domain/types";
import { BellProvider } from "../bell/bell";
import { LanguageProvider } from "../language";
import { groupChoice, unlinkedGroup } from "./choice";
import { pictures } from "./hero";
import { Home } from "./home";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));

const viewer = { name: "Ari Sol", email: "ari@example.test", photo: null, language: null, theme: null, past: false, change: "/?local=1" };
const person = (id: string, name: string, email: string | null = id + "@example.test") =>
  ({ id, name, email, photo: null, joined: !!email, language: null, theme: null, messages: {} });
const workout = (id: string, by: string, once = false) => ({
  id, people: [by], type: "gym", date: "2027-01-0" + id, createdAt: `2027-01-0${id}T10:00:00Z`, createdBy: by, notes: [],
  photos: [{ id: "photo-" + id, by, once, seenBy: [] }], shares: [{ group: "g", by }],
});
const state: State = {
  people: [person("ari", "Ari Sol"), person("mora", "Mora Paz"), person("teo", "Teo", null)],
  groups: [{ id: "g", name: "Club", admins: ["ari"], types: [], people: ["ari", "mora", "teo"].map(id => ({ id, name: id })) }],
  workouts: [workout("1", "ari"), workout("2", "mora", true), workout("3", "mora")],
};
const render = (props: Partial<Parameters<typeof Home>[0]>, invitations: Parameters<typeof BellProvider>[0]["initial"] = []) =>
  renderToStaticMarkup(<LanguageProvider language="es" theme={null}>
    <BellProvider person="ari" today="2027-01-01" initial={invitations}>
      <Home viewer={viewer} person="ari" groups={[]} creation="open" failed={false} {...props} />
    </BellProvider>
  </LanguageProvider>);

it("never offers a one-time photo and names who took each of the others", () => {
  const choice = groupChoice(state, state.groups[0], "ari", "2027", true);
  expect(choice).toMatchObject({ count: 1, photo: null, started: true, alone: false, pending: 0, photos: [{ id: "photo-3", by: "Mora" }, { id: "photo-1", by: "Ari" }] });
  expect(choice.activity).toHaveLength(2);
});

it("fills missing photos with drawn ones", () => {
  const filled = pictures([{ id: "one", by: "Ari" }], 3);
  expect(filled.map(p => p.photo?.id)).toEqual(["one", undefined, undefined]);
  expect(new Set(filled.map(p => p.type)).size).toBe(3);
});

it("offers only names without an account, and none to someone who already has a profile", () => {
  expect(unlinkedGroup(state, state.groups[0], undefined, "2027")).toEqual(
    { id: "g", name: "Club", count: 3, people: [{ id: "teo", name: "Teo", photo: null, count: 0 }], names: [expect.stringContaining("Ari"), expect.stringContaining("Mora"), "Teo"] });
  expect(unlinkedGroup(state, state.groups[0], state.people[0], "2027").people).toEqual([]);
});

it("puts linking before managing and keeps the address in the menu", () => {
  const html = render({ link: unlinkedGroup(state, state.groups[0], undefined, "2027") });
  expect(html.indexOf("Vincular mi nombre")).toBeLessThan(html.indexOf("Administrar grupo"));
  expect(html).not.toContain(viewer.email);
  expect(html).not.toContain("/api/photos/");
});

it("shows an invitation with drawn pictures, the group count and no tick", () => {
  const html = render({}, [{ id: "i", group: "Remeros", by: "Mora Paz", deferred: true, count: 0, total: 42 }]);
  expect(html).toMatch(/Entrenos del grupo este año.*Invitación de Mora.*Remeros.*Aceptar invitación<svg[^>]*arrow-right.*Rechazar.*href="\/nuevo".*Crear grupo/);
  expect(html).not.toContain("/api/photos/");
  expect(html).toContain("data-linked-invitation");
  expect(render({}, [{ id: "i", group: "Remeros", by: "", deferred: true, count: 48, total: 90 }])).toContain("Tus 48 entrenos siguen ahí.");
});

const fresh = { id: "n", name: "Nuevo", photo: "/tipos/gym.jpg", count: 0, started: false, alone: true, pending: 0, photos: [], activity: [] };

it("says what is going on in a group: news, then invitations, then only you", () => {
  expect(render({ groups: [fresh] })).toMatch(/gym\.jpg.*Solo vos.*Entrar al grupo.*Nuevo grupo/);
  expect(render({ groups: [{ ...fresh, pending: 2 }] })).toContain("2 invitaciones pendientes");
  expect(render({ groups: [{ ...fresh, alone: false }] })).toContain("Al día");
});

it("replaces the new group button with the limit, also beside an invitation", () => {
  const invitation = { id: "i", group: "Remeros", by: "Mora Paz", deferred: true, count: 0, total: 42 };
  const full = render({ groups: [fresh, { ...fresh, id: "m" }], creation: "full" }, [invitation]);
  expect(full).toContain("Ya creaste 5 grupos.");
  expect(full).toContain("Invitación de Mora · Remeros");
  expect(full).not.toContain('href="/nuevo"');
  expect(render({ creation: "full" }, [invitation])).not.toContain("Crear grupo");
});

it("starts somebody without a group with one button", () => {
  const html = render({});
  expect(html).toMatch(/El primer entreno de Mora.*¿Con quién entrenás\?.*href="\/nuevo".*Crear grupo/);
  expect(html).not.toContain("Cómo recibir");
});

it("opens the list of names straight from managing the group", () => {
  const link = unlinkedGroup(state, state.groups[0], undefined, "2027");
  expect(render({ link, linking: true })).toMatch(/¿Cuál sos vos\?.*Teo.*No estoy en la lista/);
  expect(render({ linking: true })).not.toContain("¿Cuál sos vos?");
});

it("links the phone logo back to the group camera without a visible wordmark", () => {
  const group = groupChoice(state, state.groups[0], "ari", "2027", true);
  const html = render({ groups: [group] });
  expect(html).toMatch(/aria-label="Entrenos"[^>]*href="\/g\/g"><svg width="28"[^>]*aria-hidden="true">.*?<\/svg><\/a>/);
  expect(html).not.toContain(">Entrenos</a>");
});

it("enters a group by its row and opens its people by the icon beside it, admin or not", () => {
  const html = render({ groups: [true, false].map((admin, i) => ({ ...groupChoice(state, state.groups[0], "ari", "2027", true), id: "g" + i, name: "Club " + i, admin })) });
  for (const i of [0, 1]) {
    expect(html).toMatch(new RegExp('<a [^>]*href="/g/g' + i + '"'));
    expect(html).toMatch(new RegExp('<a [^>]*aria-label="[^"]+ · Club ' + i + '"[^>]*href="/g/g' + i + '/admin\\?view=people"[^>]*><svg[^>]*lucide-users'));
  }
  expect(html).not.toContain("lucide-chevron-right");
});
