import { photoUrl } from "@/lib/client/workouts";
import { type Bounds, boundsTransform, photoBox, play, returnPhoto, tileFrame } from "./movement";
import { reducedMotion } from "@/components/ui/motion";
import styles from "./viewer.module.css";

export function thumbnail(media: Pick<HTMLElement, "dataset">, previous: Element | null) {
  if (previous?.querySelector("[data-stack]")) return document.querySelector<HTMLElement>("[data-stack]");
  const { post, by } = media.dataset;
  if (previous?.querySelector("[data-gallery-post]")) {
    return Array.from(document.querySelectorAll<HTMLElement>("[data-gallery-post]"))
      .find(tile => tile.dataset.galleryPost === post);
  }
  const matches = (tile: HTMLElement) => tile.dataset.storyPost === post && tile.dataset.storyBy === by;
  const pressed = previous?.querySelector<HTMLElement>("[data-story-post]");
  if (pressed?.isConnected && matches(pressed)) return pressed;
  const section = pressed?.closest("section, main");
  const selector = "[data-story-post]:not([data-compact])";
  if (section?.isConnected) {
    const day = !!pressed?.closest("article");
    const local = Array.from(section.querySelectorAll<HTMLElement>(selector))
      .find(tile => matches(tile) && !!tile.closest("article") === day && !tile.closest("dialog"));
    if (local) return local;
  }
  return Array.from(document.querySelectorAll<HTMLElement>(selector))
    .find(tile => matches(tile) && !tile.closest("dialog"));
}

export function arrive(stage: HTMLElement, direction: number) {
  const moving = stage.getAnimations?.().some(animation => animation.playState === "running");
  const start = moving ? getComputedStyle(stage) : undefined;
  play(stage, [
    { opacity: start?.opacity ?? .25, transform: start?.transform ?? `translateX(${direction * 18}px)` },
    { opacity: 1, transform: "none" },
  ], "surface");
}

const full = { transform: "none", clipPath: "inset(0% 0% round 0px)", opacity: 1 };

function fly(host: HTMLElement, image: HTMLImageElement, rect: Bounds, frames: Keyframe[]) {
  image.inert = true;
  image.className = styles.flight;
  image.setAttribute("aria-hidden", "true");
  Object.assign(image.style, {
    left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px",
  });
  host.append(image);
  const animation = play(image, frames, "hinge");
  const remove = () => { if (image.parentElement === host) image.remove(); };
  if (animation) animation.finished.then(remove, remove);
  else remove();
}

function interrupted(image: HTMLImageElement, rect: Bounds) {
  return {
    transform: boundsTransform(rect, image.getBoundingClientRect()),
    clipPath: getComputedStyle(image).clipPath,
  };
}

function tileImage(target?: HTMLElement | null) {
  return target?.querySelector<HTMLImageElement>(target.dataset.stack !== undefined ? ":scope > :last-child img" : "img");
}

function leave(media: HTMLElement, target?: HTMLElement | null) {
  if (media.dataset.once === "true") {
    if (target) arrive(target, 0);
    return;
  }
  if (reducedMotion()) return;
  const opening = media.closest("dialog")?.querySelector<HTMLImageElement>(`.${styles.flight}`);
  const image = media.querySelector<HTMLImageElement>('span[role="status"] > img') ?? opening;
  if (!image || !returnPhoto(false, image.src)) return;
  const stage = media.querySelector<HTMLElement>(`.${styles.stage}`)!;
  const rect = photoBox(stage.getBoundingClientRect(), image);
  if (!rect) return;
  const start = opening ? interrupted(opening, rect) : full;
  const tile = (tileImage(target) ?? target)?.getBoundingClientRect();
  fly(document.body, image, rect, [start, tileFrame(rect, tile)]);
}

export function openViewer(dialog: HTMLDialogElement) {
  const previous = document.activeElement;
  const media = dialog.querySelector<HTMLElement>(`.${styles.media}`)!;
  const target = thumbnail(media, previous);
  const returning = document.querySelector<HTMLImageElement>(`.${styles.flight}`);
  const tilePhoto = tileImage(target);
  const source = media.dataset.photo && tilePhoto?.getAttribute("src") !== photoUrl(media.dataset.photo)
    ? undefined : tilePhoto;
  const tile = source?.getBoundingClientRect();
  dialog.showModal();
  const rect = source && photoBox(media.getBoundingClientRect(), source);
  if (rect && source && returnPhoto(media.dataset.once === "true", source.src) && !reducedMotion() && typeof dialog.animate === "function") {
    const start = returning?.src === source.src ? interrupted(returning, rect) : tileFrame(rect, tile);
    play(dialog, [{ backgroundColor: "transparent", boxShadow: "none" }, {}], "hinge");
    for (const child of dialog.children) play(child, [{ opacity: 0 }, { opacity: 1 }], "hinge");
    const image = new Image();
    image.src = source.src;
    fly(dialog, image, rect, [start, full]);
  } else arrive(media, 0);
  returning?.remove();

  return () => {
    const current = dialog.querySelector<HTMLElement>(`.${styles.media}`);
    const destination = current && thumbnail(current, previous);
    if (current) leave(current, destination);
    dialog.close();
    const focus = destination?.closest("button,a") ?? previous;
    if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
  };
}
