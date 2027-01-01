function byline(more: (count: number) => string) {
  return (names: string[]) => names.length > 2 ? [names[0], more(names.length - 1)] : names;
}

const es = {
  byline: byline(n => `y ${n.toLocaleString("es-UY")} más`),
  previous: "Día anterior",
  next: "Día siguiente",
  gallery: "Galería",
  empty: "Sin entrenos",
  mine: "Mi foto",
  fresh: "Nuevo",
  count: (n: number) => `${n.toLocaleString("es-UY")} ${n === 1 ? "nueva" : "nuevas"}`,
  changed: "Volvé a entrar con la cuenta que eligió la foto.",
  attached: "Ya agregaste una foto a este entreno.",
};

const en: typeof es = {
  byline: byline(n => `and ${n.toLocaleString("en-US")} more`),
  previous: "Previous day",
  next: "Next day",
  gallery: "Gallery",
  empty: "No workouts",
  mine: "My photo",
  fresh: "New",
  count: n => `${n.toLocaleString("en-US")} new`,
  changed: "Sign back in with the account that selected this photo.",
  attached: "You already added a photo to this workout.",
};

export const day = { es, en };
