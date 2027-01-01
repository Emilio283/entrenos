import { readFile } from "node:fs/promises";
import { standardTypes } from "../lib/domain/group-types.ts";
import { updateDocument, writePhoto } from "../lib/storage.ts";

const size = Number(process.argv[2] ?? 4);
if (![4, 5, 8, 12].includes(size)) throw new Error("Use npm run sample -- 4, 5, 8 or 12");
if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  throw new Error("Local development only");
}
process.env.NODE_ENV = "development";
process.env.LOCAL_DATA_DIR ||= ".data";

const names = [
  "Lola Paz", "Teo Sol", "Vera Gil", "Nico Luz", "Inés Mar", "Santi Rey",
  "Alma Ríos", "Bruno Lago", "Cata León", "Ivo Cano", "Mora Vidal", "Tomi Cruz",
];
const people = names.slice(0, size).map((_, i) => ({
  id: "sample-" + i,
  email: "sample-" + i + "@example.test",
  photo: null,
  joined: true,
  language: null,
  theme: null,
  messages: {},
}));
const group = {
  id: "entrenos",
  name: "Entrenos",
  adminEmail: people[0].email,
  people: people.map(({ id }, index) => ({ id, name: names[index] })),
  types: standardTypes,
};
const scenes = [
  ["gym", "kettlebell"], ["escalada", "climbing-holds"], ["natacion", "pool"],
  ["kickboxing", "boxing-gloves"], ["cardio", "track-cones"], ["calistenia", "rings"],
  ["gym", "dumbbells"], ["otro", "ball"],
];
const images = await Promise.all(scenes.map(async ([type, name]) => {
  const bytes = await readFile(new URL("./sample-photos/" + name + ".jpg", import.meta.url));
  return { type, bytes: Uint8Array.from(bytes).buffer };
}));

const lines = [
  "Por fin salió la ruta larga.", "Poca agua y mucho viento, igual valió la pena.",
  "Volví después de dos semanas.", "El jueves repetimos.", "Costó arrancar.",
];
const workouts = [];
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Montevideo" });
for (let day = 364; day >= 0; day--) {
  const date = new Date(Date.parse(today) - day * 86400000).toISOString().slice(0, 10);
  for (const [index, person] of people.entries()) {
    if (day === 0 ? index >= 2 : Math.random() > 0.6 - index * 0.025) continue;
    const by = person.id;
    const { type, bytes } = images[workouts.length % images.length];
    const photos = [];
    if (day < 60 || workouts.length % 3 === 0) {
      const id = "sample-" + workouts.length;
      await writePhoto("photos/" + id + ".jpg", bytes);
      photos.push({ id, by, once: workouts.length % 9 === 0, seenBy: [] });
    }
    const participants = [by];
    if (workouts.length % 5 === 0) {
      participants.push(people[(index + 1) % size].id);
      if (workouts.length % 10 === 0) participants.push(people[(index + 2) % size].id);
    }
    workouts.push({
      id: crypto.randomUUID(),
      people: participants,
      type,
      date,
      createdAt: date + "T" + (10 + index) + ":00:00Z",
      createdBy: by,
      photos,
      notes: workouts.length % 4 ? [] : [{ by, text: lines[workouts.length % lines.length] }],
      shares: [{ group: group.id, by }],
    });
  }
}
await updateDocument("state.json", async () => null, () => ({ people, groups: [group], workouts }));
console.log(`Generated ${people.length} people and ${workouts.length} workouts`);
