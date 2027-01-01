import { TYPES } from "../lib/data.ts";
import { standardTypes } from "../lib/domain/group-types.ts";
import calendar from "./sample-calendar.json" with { type: "json" };

const names = [
  "Luna Paz", "Teo Vidal", "Alma Ríos", "Bruno Gil", "Maximiliano", "María Guadalupe",
  "Luz Pérez", "Luz Ruiz", "Tomás", "Camila", "Ivo", "Valentina", "Flor Vidal", "Lucas Mar",
  "Lola Vera", "Juan Soto", "Clara León", "Ivo Luna", "Nina Díaz", "Pablo Vila", "Renata Gil",
  "Tina Alba", "Alan Ruiz", "Ada Costa", "Dani Sol", "Beto Ríos", "Ema Silva", "Nico Prado",
  "Rita Ruiz", "Luis Rey",
];
const clubs = ["Los del gym", "Escalada domingo", "Natación", "Básquet del jueves", "Parque Rodó", "Kickboxing"];
const scenes = ["kettlebell", "rings", "pool", "boxing-gloves", "track-cones", "climbing-holds", "ball", "dumbbells"];
const scenarios = ["desktop", "desktop-hoy-viewer", "hoy", "viewer", "phone-gallery", "camera-and-entry",
  "share-and-profile", "whatsapp-and-done", "text", "groups", "person", "workout-types", "brand", "stress", "empty"];
const sequence = length => Array.from({ length }, (_, index) => index);
const dayOfYear = day => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
const at = (date, time) => new Date(date + "T" + time + ":00-03:00").toISOString();

export function fixtures(key = "desktop", option) {
  const numeric = /^\d+$/.test(key);
  const size = Number(numeric ? key : option ?? (key === "stress" ? 12 : 4));
  if ((!numeric && !scenarios.includes(key)) || ![1, 4, 5, 8, 12, 30].includes(size)) {
    throw new Error("Use npm run sample -- " + scenarios.join(" | ") + " [1|4|5|8|12|30]");
  }
  const files = new Map();
  const people = [], groups = [], workouts = [], responses = [];
  const settings = key === "groups" || key === "person";
  const share = key === "share-and-profile";
  const done = key === "whatsapp-and-done";
  const camera = key === "camera-and-entry";
  const desktop = numeric || ["desktop", "desktop-hoy-viewer", "hoy", "viewer"].includes(key);
  const id = i => "sample-" + i;

  function picture(name) {
    const key = id(files.size);
    files.set(key, name);
    return key;
  }

  function group(name, members, admin = 0) {
    const group = {
      id: groups.length ? "club-" + groups.length : "entrenos",
      name, admins: [id(admin)], types: standardTypes,
      people: members.map(i => {
        const uid = id(i);
        if (!people.some(p => p.id === uid)) {
          let photo = null;
          if (key === "person" && !i) photo = "/api/people/photos/" + picture("pool");
          if (!settings && i < 4) photo = "/tipos/" + TYPES[[0, 5, 2, 3][i]] + ".jpg";
          people.push({
            id: uid, email: uid + "@example.test", photo, joined: !(key === "groups" && i === 3),
            language: null, theme: null, messages: {},
          });
        }
        return { id: uid, name: settings ? names[i] : ["Jano", "Damián", "Nico", "Fran"][i] ?? names[i] };
      }),
    };
    groups.push(group);
    return group;
  }

  const main = group(key === "brand" ? "La vuelta" : clubs[0], sequence(size));
  if (key === "groups" || key === "workout-types") {
    main.types = [0, 1, 2, 3, 5].map(i => standardTypes[i]).concat(
      { id: "vela", name: "Vela", shown: true, photo: picture("pool") }, standardTypes[6]);
  }
  function post(day, type, members, images, time, target = main) {
    const date = dayOfYear(day);
    const by = id(members[0]);
    const w = {
      id: "workout-" + workouts.length, type: TYPES[type], date, createdBy: by,
      createdAt: at(date, time ?? String(7 + day % 13).padStart(2, "0") + ":30"),
      people: members.map(id), shares: [{ group: target.id, by }], notes: [],
      photos: images.map((scene, index) => ({
        id: picture(scenes[scene]), by: id(members[index]), once: false, seenBy: [],
      })),
    };
    workouts.push(w);
    return w;
  }

  function thread(w, comments, votes) {
    const order = main.people.map(p => p.id).filter(i => i !== w.createdBy && i !== id(0));
    order.push(id(0));
    if (w.createdBy !== id(0)) order.push(w.createdBy);
    const event = i => ({ by: order[i % order.length], at: new Date(Date.parse(w.createdAt) + (i + 1) * 60000).toISOString() });
    responses.push({
      group: main.id, workout: w.id,
      reactions: votes.slice(0, size).map((kind, i) => ({ kind, ...event(i) })),
      comments: comments.map((text, i) => ({ id: w.id + "-" + i, text, replyTo: null, ...event(i) })),
    });
  }

  function history(target, count, type) {
    for (let i = 0; i < count; i++) post(330 - i, type, [0], [type], undefined, target);
  }

  if (settings) {
    const other = group("Remeros", [0, 1, 2], 1);
    if (key === "person") {
      history(main, 48, 0);
      history(other, 21, 2);
    } else group("Las 7 AM", [0, 1, 2, 3]);
  } else if (key === "text" || key === "stress") {
    const rows = [
      [0, 0, "17:05", "Volví a levantar lo de antes 💪"], [2, 2, "15:20", "Último largo y a casa 🏊"],
      [1, 5, "13:42", "Por fin salió la vía azul."], [3, 4, "12:15", ""],
      [1, 3, "11:53", "Unos rounds antes de cenar 🥊"], [2, 4, "11:37", "Cinco kilómetros sin parar."],
      [1, 1, "10:56", ""], [3, 0, "10:12", "Hoy se entrenó con lluvia."], [1, 7, "09:48", ""],
      [2, 2, "08:15", "Un poquito más que ayer."], [1, 5, "07:25", ""], [3, 4, "06:30", "Terminamos temprano 🙌"],
    ];
    const stress = key === "stress";
    if (stress) {
      for (let i = 0; i < 288; i++) post(305 + Math.floor(i / 11), i % 7, [i % size], [i % 8]);
    } else {
      group(clubs[1], sequence(size));
      group(clubs[2], sequence(size));
    }
    rows.forEach(([who, scene, time, text], i) => {
      const shared = stress && i === 0 && size > 1;
      const w = post(332, scene % 7, shared ? [0, 3 % size] : [who % size],
        shared ? [0, 7] : stress && i === 2 && size > 1 ? [] : [scene], time);
      if (text) w.notes.push({ by: w.createdBy, text });
      if (shared) w.notes.push({ by: w.people[1], text: "Las últimas dos repeticiones fueron gracias a Jano 🙌" });
      if (i === 3 || (stress && i === 4)) {
        w.photos[0].once = true;
        if (i === 4) w.photos[0].seenBy = [id(0)];
      }
      if (!i) thread(w, ["¡Bien ahí!", "Mañana me sumo 💪"], ["fire", "clap"]);
      else thread(w, i % 2 ? ["¡Vamos!"] : [], i % 2 ? [] : ["clap"]);
    });
  } else if (!["empty", "brand", "workout-types"].includes(key)) {
    const roster = [1, 0, 2, 3];
    const teams = [[1, 0, 4, 5], [0, 2, 6, 7], [0, 3, 1, 8], [0, 3, 2, 9]];
    const extra = [161, 145, 129, 97, 81, 53, 28, 7];
    const types = [5, 2, 6, 4];
    const other = share ? teams.map((members, i) => group(clubs[i + 1], members)) : [];
    if ((desktop && !numeric) || key === "phone-gallery") {
      group(clubs[1], sequence(size), size > 1 ? 1 : 0);
      if (desktop) group(clubs[2], sequence(size), size > 1 ? 1 : 0);
    }
    const latest = [];
    function record(day, person, type, scene) {
      if (person < size) latest[person] = post(day, type, [person], [scene]);
      other.forEach((team, i) => {
        if (teams[i].includes(person) && (day * 3 + (person < 4 ? roster[person] : person) * 7 + i + 1) % 10 < [3,5,2,4][i])
          post(day, types[i], [person], [types[i]], undefined, team);
      });
    }
    calendar.forEach((line, i) => {
      for (const [index, value] of [...line].entries()) {
        if (value !== "-") record(index + 1, roster[i], Number(value), value === "0" && index % 2 ? 7 : Number(value));
      }
    });
    for (let i = 4; i < (share ? 10 : size); i++) {
      const total = extra[i - 4] ?? 36 - i;
      for (let j = total - 1; j >= 0; j--) {
        const type = [0, 1, 0, 3, 4, 2, 5, 6][(i - 4 + j) % 8];
        record(330 - Math.floor(j * 329 / total), i, type, type === 0 && j % 2 === 0 ? 7 : type);
      }
    }
    function once(w, viewers) {
      if (w) Object.assign(w.photos[0], { once: true, seenBy: viewers.filter(i => i < size).map(id) });
    }
    once(latest[0], [2, 3]);
    once(latest[2], [0]);
    post(331, 0, size > 3 ? [0, 3] : [0], size > 3 ? [0, 7] : [0], "09:30");
    if (size > 3) once(post(331, 3, [done ? 1 : 3], [3], "19:15"), []);
    if (!share && !done) post(332, 5, size > 1 ? [1, 0] : [0], [5], "08:20");
    if (size > 2) post(332, 2, [2], [2], "12:45");
    if (done) post(332, 5, size > 3 ? [0, 3] : [0], [5], "17:01");
    if (camera) history(group(clubs[1], [0, 4, 5, 6], 4), 11, 5);
    if (desktop || key === "phone-gallery") {
      people[0].bellReadAt = at(dayOfYear(332), "08:20");
      for (const w of workouts) {
        const target = w.type === "escalada" ? groups[1] : w.type === "natacion" && groups[2];
        if (target) w.shares.push({ group: target.id, by: w.createdBy });
        if (!desktop) continue;
        thread(w, ["¡Qué buena salida!", "Mañana me sumo, ¿a qué hora van?", "A las siete, como siempre."], ["heart", "fire"]);
        if (w.people[1] === id(0)) {
          const response = responses.at(-1);
          response.tags = [{ to: id(0), by: w.createdBy, at: w.createdAt }];
        }
      }
    }
  }
  return { state: { people, groups, workouts, responses }, files };
}
