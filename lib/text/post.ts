import { namesOf } from "./names";

const es = {
  write: "Contá algo…", more: "más",
  groups: "Grupos",
  options: "Más opciones",
  leave: "Salir del entreno",
  left: "Saliste del entreno",
  confirm: "¿Eliminar el entreno de todos los grupos?",
  consequences: "Se borran las fotos y se descuenta el entreno de cada participante.",
  deleteAll: "Eliminar de todos los grupos",
  cancel: "Cancelar",
  viewer: "Fotos del entreno",
  photo: (name: string) => `Foto de ${name}`,
  previous: "Foto anterior",
  next: "Foto siguiente",
  position: (i: string, total: string) => `Foto ${i} de ${total}`,
  empty: "Sin foto",
  add: "Agregar mi foto",
  wrongAccount: "Hay otra cuenta activa. Volvé a la tuya.",
  once: "Ver una vez",
  seen: "Ya la viste",
  seenBy: (names: string[]) => names.length
    ? `${names.length === 1 ? "La vio" : "La vieron"} ${namesOf(names.map(name => ({ name })), "es")}`
    : "Sin abrir",
  failed: "No se pudo abrir la foto.",
};

const en: typeof es = {
  write: "Say something…", more: "more",
  groups: "Groups",
  options: "More options",
  leave: "Leave workout",
  left: "You left the workout",
  confirm: "Delete this workout from all groups?",
  consequences: "The photos will be deleted and each participant’s workout count will go down by one.",
  deleteAll: "Delete from all groups",
  cancel: "Cancel",
  viewer: "Workout photos",
  photo: name => `Photo by ${name}`,
  previous: "Previous photo",
  next: "Next photo",
  position: (i, total) => `Photo ${i} of ${total}`,
  empty: "No photo",
  add: "Add my photo",
  wrongAccount: "Someone else is signed in. Switch back to your account.",
  once: "View once",
  seen: "Already viewed",
  seenBy: names => names.length ? `Seen by ${namesOf(names.map(name => ({ name })), "en")}` : "Unopened",
  failed: "Couldn’t open the photo.",
};

export const post = { es, en };
