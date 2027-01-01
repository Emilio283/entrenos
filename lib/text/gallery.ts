const es = {
  account: "Mi cuenta", language: "Idioma", spanish: "Español", english: "English",
  theme: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro",
  change: "Cambiar foto de perfil", remove: "Quitar foto de perfil", take: "Sacar foto",
  pick: "Elegir foto", zoom: "Zoom", move: "Mover foto con las flechas", invalid: "No se pudo abrir la foto",
  title: "Galería", year: "El año", all: "Todos", month: "Mes",
  person: "Filtrar por persona", once: "Ver una vez", opened: "Ya la viste",
  unseen: "Sin abrir", seen: (n: number) => n === 1 ? "La vio 1" : `La vieron ${n.toLocaleString("es-UY")}`,
  place: (rank: string, size: string) => `Puesto ${rank} de ${size}`,
  empty: "Sin entrenos este mes",
};

const en: typeof es = {
  account: "My account", language: "Language", spanish: "Español", english: "English",
  theme: "Theme", system: "System", light: "Light", dark: "Dark",
  change: "Change profile photo", remove: "Remove profile photo", take: "Take photo",
  pick: "Choose photo", zoom: "Zoom", move: "Move photo with arrow keys", invalid: "Couldn’t open this photo",
  title: "Gallery", year: "This year", all: "All", month: "Month",
  person: "Filter by person", once: "View once", opened: "Already viewed",
  unseen: "Unopened", seen: n => `Seen by ${n.toLocaleString("en-US")}`,
  place: (rank, size) => `Rank ${rank} of ${size}`,
  empty: "No workouts this month",
};

export const gallery = { es, en };
