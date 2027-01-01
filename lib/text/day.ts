const es = {
  previous: "Día anterior",
  next: "Día siguiente",
  gallery: "Galería",
  empty: "Sin entrenos",
  none: "Sin foto",
  once: "Ver una vez",
  seen: "Ya la viste",
  add: "Agregar mi foto",
  mine: "Mi foto",
  photo: (name: string) => `Foto de ${name}`,
  fresh: "Nuevo",
  count: (n: number) => `${n.toLocaleString("es-UY")} ${n === 1 ? "nueva" : "nuevas"}`,
  attached: "Ya agregaste una foto a este entreno.",
};

const en: typeof es = {
  previous: "Previous day",
  next: "Next day",
  gallery: "Gallery",
  empty: "No workouts",
  none: "No photo",
  once: "View once",
  seen: "Already viewed",
  add: "Add my photo",
  mine: "My photo",
  photo: (name: string) => `Photo by ${name}`,
  fresh: "New",
  count: n => `${n.toLocaleString("en-US")} new`,
  attached: "You already added a photo to this workout.",
};

export const day = { es, en };
