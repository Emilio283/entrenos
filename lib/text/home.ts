const es = {
  who: "¿Con quién entrenás?",
  created: "Creaste este grupo", admin: "Administrás este grupo.", link: "Vincular mi nombre",
  find: "Elegí tu nombre en la lista del grupo para recuperar tus fotos y tu contador.",
  which: "¿Cuál sos vos?",
  pick: (group: string) => `Elegí tu nombre en ${group}. Vas a conservar los entrenos que ya sumaste.`,
  missing: "No estoy en la lista",
  elsewhere: (missing: string) => `No podés vincular este nombre acá. Volvé y elegí «${missing}» para entrar con otro nombre.`,
  join: (group: string) => `Sumate a ${group}`, seen: "Este es el nombre que van a ver tus amigos.",
  taken: "Ese nombre ya está en la lista.", name: "Tu nombre",
  sure: (name: string) => `¿Sos ${name}?`, yes: (name: string) => `Sí, soy ${name}`, another: "Elegir otro nombre",
  result: (count: number, name: string, group: string) => count
    ? `Al vincular tu cuenta vas a ver ${count === 1 ? "el entreno" : `los ${count.toLocaleString("es-UY")} entrenos`} de ${name} en ${group}.`
    : `Al vincular tu cuenta vas a entrar a ${group} como ${name}.`,
  from: (by: string) => by ? `Invitación de ${by}` : "Invitación",
  accept: "Aceptar invitación", decline: "Rechazar",
  declining: "¿Rechazar la invitación?",
  again: (by: string, group: string) => `${by ? by + " tendrá" : "Van a tener"} que volver a invitarte a ${group}.`,
  yours: "Tu grupo", enter: "Entrar al grupo",
  upToDate: "Al día", activity: "Actividad", mineAll: "Tus entrenos del año",
  mine: "Tus entrenos de este año", total: "Entrenos del grupo este año",
  pictures: "Ver otras fotos",
};

const en: typeof es = {
  who: "Who do you train with?",
  created: "You created this group", admin: "You manage this group.", link: "Link my name",
  find: "Choose your name in the group’s list to get back your photos and your counter.",
  which: "Which one is you?",
  pick: group => `Choose your name in ${group}. You keep the workouts you already added.`,
  missing: "I’m not on the list",
  elsewhere: missing => `You can’t link this name here. Go back and choose “${missing}” to join under another name.`,
  join: group => `Join ${group}`, seen: "This is the name your friends will see.",
  taken: "That name is already on the list.", name: "Your name",
  sure: name => `Are you ${name}?`, yes: name => `Yes, I’m ${name}`, another: "Choose another name",
  result: (count, name, group) => count
    ? `Once linked, you’ll see ${name}’s ${count === 1 ? "workout" : `${count.toLocaleString("en-US")} workouts`} in ${group}.`
    : `Once linked, you’ll join ${group} as ${name}.`,
  from: by => by ? `${by} invited you` : "Invitation",
  accept: "Accept invitation", decline: "Decline",
  declining: "Decline invitation?",
  again: (by, group) => `${by || "They"} will need to invite you to ${group} again.`,
  yours: "Your group", enter: "Open group",
  upToDate: "All caught up", activity: "Activity", mineAll: "Your workouts this year",
  mine: "Your workouts this year", total: "Group workouts this year",
  pictures: "More photos",
};

export const home = { es, en };
