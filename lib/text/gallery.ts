const es = {
  account: "Mi cuenta", language: "Idioma", spanish: "Español", english: "English",
  theme: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro",
  change: "Cambiar foto de perfil", remove: "Quitar foto de perfil", take: "Sacar foto",
  pick: "Elegir foto", zoom: "Zoom", move: "Mover foto con las flechas", invalid: "No se pudo abrir la foto",
  older: "Más antiguos", newer: "Más recientes", type: "Tipo", title: "Galería", year: "El año", all: "Todos", month: "Mes",
  seenByCount: (count: number) => count === 1 ? "La vio 1" : `La vieron ${count}`,
  person: "Tipo o persona",
  place: (rank: string, size: string) => `Puesto ${rank} de ${size}`,
  mine: "Mi perfil", groupProfile: "Perfil del grupo", unranked: "Sin puesto",
  workouts: (n: number): string => n === 1 ? "entreno" : "entrenos", inYear: "en",
  viewAll: "Ver todos", inactive: "Sin actividad", search: "Buscar tipo", noResults: "Sin resultados",
  empty: "Sin entrenos este mes",
};

const en: typeof es = {
  account: "My account", language: "Language", spanish: "Español", english: "English",
  theme: "Theme", system: "System", light: "Light", dark: "Dark",
  change: "Change profile photo", remove: "Remove profile photo", take: "Take photo",
  pick: "Choose photo", zoom: "Zoom", move: "Move photo with arrow keys", invalid: "Couldn’t open this photo",
  older: "Older", newer: "Newer", type: "Activity", title: "Gallery", year: "This year", all: "All", month: "Month",
  seenByCount: count => `Seen by ${count}`,
  person: "Activity or person",
  place: (rank, size) => `Rank ${rank} of ${size}`,
  mine: "My profile", groupProfile: "Group profile", unranked: "Unranked",
  workouts: n => n === 1 ? "workout" : "workouts", inYear: "in",
  viewAll: "View all", inactive: "No activity", search: "Search types", noResults: "No results",
  empty: "No workouts this month",
};

export const gallery = { es, en };
