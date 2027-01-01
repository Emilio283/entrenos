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
  imageError: "No pudimos abrir la foto. Probá con otra.",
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
  imageError: "Couldn’t open this photo. Try another.",
};

export const day = { es, en };
