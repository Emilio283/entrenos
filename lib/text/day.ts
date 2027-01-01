const es = {
  previous: "Día anterior",
  next: "Día siguiente",
  empty: "Sin entrenos",
  add: "Agregar mi foto",
  mine: "Mi foto",
  fresh: "Nuevo",
  count: (n: number) => `${n.toLocaleString("es-UY")} ${n === 1 ? "nueva" : "nuevas"}`,
  attached: "Ya agregaste una foto a este entreno.",
};

const en: typeof es = {
  previous: "Previous day",
  next: "Next day",
  empty: "No workouts",
  add: "Add my photo",
  mine: "My photo",
  fresh: "New",
  count: n => `${n.toLocaleString("en-US")} new`,
  attached: "You already added a photo to this workout.",
};

export const day = { es, en };
