const es = {
  gallery: "Galería", enable: "Activar cámara", shoot: "Sacar foto", upload: "Subir foto",
  blocked: "Cámara no disponible. Usá el botón para sacar una foto o subí una.",
  none: "Sin foto", resume: "Seguir con el entreno", discard: "Descartar borrador",
  photo: "Tu foto", replace: "Cambiar foto", once: "Ver una vez", people: "Con quién",
  locked: "Ya vieron la foto. No podés cambiar esta opción.",
  invalid: "No pudimos abrir la foto. Probá con otra en JPG.",
  large: "La foto supera los 4 MB. Elegí una más chica.",
  same: "¿Es el mismo entreno?", different: "No, es otro", attach: "Sí, agregar mi foto",
  join: (type: string) => `Sí, sumarme a ${type}`,
  tagged: (name: string, type: string) => `${name} ya te sumó a ${type} hoy.`,
  logged: (name: string, type: string) => `${name} ya registró ${type} hoy.`,
  erase: "¿Eliminar el entreno de todos los grupos?",
  warning: "Se borran las fotos y se descuenta el entreno de cada participante.",
  cancel: "Cancelar", done: "Listo", saving: "Guardando…", access: "No tenés acceso a este grupo.",
  fresh: (n: number) => n.toLocaleString("es-UY") + (n === 1 ? " nueva" : " nuevas"),
  mine: "Mi foto", you: "Vos", more: (n: number) => `Vos y ${n.toLocaleString("es-UY")} más`,
};

const en: typeof es = {
  gallery: "Gallery", enable: "Enable camera", shoot: "Take photo", upload: "Upload photo",
  blocked: "Camera unavailable. Tap the shutter or upload a photo.",
  none: "No photo", resume: "Resume workout", discard: "Discard draft",
  photo: "Your photo", replace: "Change photo", once: "View once", people: "With whom",
  locked: "Someone has seen this photo. You can’t change this setting.",
  invalid: "Couldn’t open this photo. Try a JPG.",
  large: "Photo exceeds 4 MB. Choose a smaller one.",
  same: "Same workout?", different: "No, another one", attach: "Yes, add my photo",
  join: type => `Yes, join ${type}`,
  tagged: (name, type) => `${name} added you to ${type} today.`,
  logged: (name, type) => `${name} logged ${type} today.`,
  erase: "Delete this workout from all groups?",
  warning: "This removes the photos and lowers everyone’s count.",
  cancel: "Cancel", done: "Done", saving: "Saving…", access: "You don’t have access to this group.",
  fresh: n => `${n.toLocaleString("en-US")} new`,
  mine: "My photo", you: "You", more: n => `You and ${n.toLocaleString("en-US")} others`,
};

export const camera = { es, en };
