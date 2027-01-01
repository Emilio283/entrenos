const es = {
  create: "Nuevo grupo",
  members: (n: number) => n + (n === 1 ? " miembro" : " miembros"),
  all: (n: number) => "Ver los " + n,
  expand: "Ver todos",
  collapse: "Ver menos",
  months: "Todos los meses",
};

const en: typeof es = {
  create: "New group",
  members: n => n + (n === 1 ? " member" : " members"),
  all: n => "View all " + n,
  expand: "Show all",
  collapse: "Show less",
  months: "All months",
};

export const dashboard = { es, en };
