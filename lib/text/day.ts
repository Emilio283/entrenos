const es = {
  title: "Actividad",
  fresh: "Nuevo",
  previous: "Día anterior",
  next: "Día siguiente",
  gallery: "Galería",
  empty: "Sin entrenos",
  mine: "Mi foto",
  count: (n: number) => `${n.toLocaleString("es-UY")} ${n === 1 ? "nueva" : "nuevas"}`,
  changed: "Volvé a entrar con la cuenta que eligió la foto.",
  attached: "Ya agregaste una foto a este entreno.",
};

const en: typeof es = {
  title: "Activity",
  fresh: "New",
  previous: "Previous day",
  next: "Next day",
  gallery: "Gallery",
  empty: "No workouts",
  mine: "My photo",
  count: n => `${n.toLocaleString("en-US")} new`,
  changed: "Sign back in with the account that selected this photo.",
  attached: "You already added a photo to this workout.",
};

export const day = { es, en };
