const es = {
  backGroup: "Volver al grupo",
  search: "Buscar", none: "Sin resultados",
  viewSelected: "Ver selección", viewAll: "Ver todos",
  all: (n: number) => "Ver los " + n, selectedCount: (n: number) => n + (n === 1 ? " elegido" : " elegidos"),
  offline: "Sin conexión. Revisá la conexión y volvé a intentar.",
  close: "Cerrar",
  unsaved: "¿Salir sin guardar?", stay: "Seguir editando", discard: "Descartar cambios",
  privatePhoto: "Foto para ver una vez", removedCaption: "Descripción borrada",
  undo: "Deshacer",
  failed: "No se pudo deshacer.",
};

const en: typeof es = {
  backGroup: "Back to group",
  search: "Search", none: "No results",
  viewSelected: "View selected", viewAll: "View all",
  all: n => "See all " + n, selectedCount: n => n + " selected",
  offline: "Offline. Check your connection and try again.",
  close: "Close",
  unsaved: "Leave without saving?", stay: "Keep editing", discard: "Discard changes",
  privatePhoto: "One-time photo", removedCaption: "Caption removed",
  undo: "Undo",
  failed: "Couldn’t undo.",
};

export const ui = { es, en };
