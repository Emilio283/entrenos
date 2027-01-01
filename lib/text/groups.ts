const es = {
  news: (n: number, locale: string) => n === 1 ? "1 entreno nuevo" : n.toLocaleString(locale) + " entrenos nuevos",
  title: "Tus grupos", switch: "Cambiar de grupo", group: "Grupo", create: "Crear grupo",
  mine: (year: string) => `Mis entrenos · ${year}`,
  manageName: (name: string) => `Administrar ${name}`,
  manage: "Administrar grupo", open: "Abrir grupo", link: "Link del grupo",
  hint: "Fijalo en WhatsApp. Solo pueden entrar las cuentas de la lista.",
  copy: "Copiar link del grupo", copied: "Link copiado", people: "Personas",
  pending: "Todavía no inició sesión", admin: "Admin", add: "Agregar persona",
  edit: "Editar persona", save: "Guardar cambios", remove: "Sacar del grupo", cancel: "Cancelar",
  confirm: (name: string) => `¿Sacar a ${name} del grupo?`,
  warning: "Sus entrenos anteriores quedan en el grupo. Esta cuenta ya no va a poder entrar.",
  name: "Nombre", email: "Gmail", groupName: "Nombre del grupo",
  missing: "Escribí un nombre.", duplicateName: "Ya tenés un grupo con ese nombre.",
  invalidEmail: "Escribí una dirección de correo válida.", duplicateEmail: "Esta cuenta ya está en el grupo.",
  failed: "No se pudo guardar. Probá de nuevo.",
};

const en: typeof es = {
  news: (n, locale) => n === 1 ? "1 new workout" : n.toLocaleString(locale) + " new workouts",
  title: "Your groups", switch: "Switch groups", group: "Group", create: "Create group",
  mine: year => `My workouts · ${year}`,
  manageName: name => `Manage ${name}`,
  manage: "Manage group", open: "Open group", link: "Group link",
  hint: "Pin it in WhatsApp. Only people on the list can join.",
  copy: "Copy group link", copied: "Link copied", people: "People",
  pending: "Hasn’t signed in yet", admin: "Admin", add: "Add person",
  edit: "Edit person", save: "Save changes", remove: "Remove from group", cancel: "Cancel",
  confirm: name => `Remove ${name} from the group?`,
  warning: "Their past workouts will stay in the group. This account will lose access.",
  name: "Name", email: "Gmail", groupName: "Group name",
  missing: "Enter a name.", duplicateName: "You already have a group with that name.",
  invalidEmail: "Enter a valid email address.", duplicateEmail: "This account is already in the group.",
  failed: "Couldn’t save. Try again.",
};

export const groups = { es, en };
