const es = {
  account: "Mi cuenta", language: "Idioma", spanish: "Español", english: "English",
  theme: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro",
  removed: "Foto de perfil eliminada",
  change: "Cambiar foto de perfil", remove: "Quitar foto de perfil", take: "Sacar foto",
  pick: "Elegir foto", zoom: "Zoom", move: "Mover foto con las flechas", invalid: "No se pudo abrir la foto",
  months: "Todos los meses", title: "Galería", year: "El año", all: "Todos", month: "Mes",
  seenByCount: (count: number) => `La vieron ${count}`,
  person: "Filtrar por persona",
  place: (rank: string, size: string) => `Puesto ${rank} de ${size}`,
  empty: "Sin entrenos este mes",
};

const en: typeof es = {
  account: "My account", language: "Language", spanish: "Español", english: "English",
  theme: "Theme", system: "System", light: "Light", dark: "Dark",
  removed: "Profile photo removed",
  change: "Change profile photo", remove: "Remove profile photo", take: "Take photo",
  pick: "Choose photo", zoom: "Zoom", move: "Move photo with arrow keys", invalid: "Couldn’t open this photo",
  months: "All months", title: "Gallery", year: "This year", all: "All", month: "Month",
  seenByCount: count => `Seen by ${count}`,
  person: "Filter by person",
  place: (rank, size) => `Rank ${rank} of ${size}`,
  empty: "No workouts this month",
};

export const gallery = { es, en };
