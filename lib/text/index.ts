import { person } from "./person";
import { camera } from "./camera";
import { dashboard } from "./dashboard";
import { day } from "./day";
import { en } from "./en";
import { es } from "./es";
import { gallery } from "./gallery";
import { groups } from "./groups";
import { home } from "./home";
import { post } from "./post";
import { responses } from "./responses";
import { share } from "./share";
import { ui } from "./ui";

export const text = {
  es: { person: person.es,
    ...es,
    ui: ui.es,
    post: post.es,
    groups: groups.es,
    home: home.es,
    camera: camera.es,
    day: day.es,
    gallery: gallery.es,
    dashboard: dashboard.es,
    share: share.es,
    responses: responses.es,
  },
  en: { person: person.en,
    ...en,
    ui: ui.en,
    post: post.en,
    groups: groups.en,
    home: home.en,
    camera: camera.en,
    day: day.en,
    gallery: gallery.en,
    dashboard: dashboard.en,
    share: share.en,
    responses: responses.en,
  },
};
