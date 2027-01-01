import { boundsTransform, play, returnPhoto } from "./movement";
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

function leave(media: HTMLElement, target?: HTMLElement | null) {
  const once = media.dataset.once === "true";
  const image = media.querySelector<HTMLImageElement>('span[role="status"] > img');
  if (!image || !returnPhoto(once, image.src)) {
    if (once && target) arrive(target, 0);
    return;
  }
  const rect = image.getBoundingClientRect();
  const transform = boundsTransform(rect, target?.getBoundingClientRect());
  image.inert = true;
  image.className = styles.flight;
  image.setAttribute("aria-hidden", "true");
  Object.assign(image.style, {
    left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px",
  });
  document.body.append(image);
  const animation = play(image, [{ transform: "none", opacity: 1 }, transform ? { transform } : { opacity: 0 }], "hinge");
  const remove = () => image.remove();
  if (animation) animation.finished.then(remove, remove);
  else remove();
}

export function openViewer(dialog: HTMLDialogElement) {
  const previous = document.activeElement;
  const media = dialog.querySelector<HTMLElement>(`.${styles.media}`)!;
  const target = thumbnail(media, previous);
  const returning = document.querySelector<HTMLImageElement>(`.${styles.flight}`);
  const thumbnailImage = target?.querySelector("img");
  const origin = returning && returning.src === thumbnailImage?.src ? returning : target;
  const from = origin?.getBoundingClientRect();
  returning?.remove();
  dialog.showModal();
  const rect = media.getBoundingClientRect();
  const transform = boundsTransform(rect, from);
  if (transform && media.dataset.once !== "true") {
    dialog.style.transformOrigin = `50% ${rect.top - dialog.getBoundingClientRect().top + rect.height / 2}px`;
    play(dialog, [{ transform }, { transform: "none" }], "hinge");
    for (const child of dialog.children) {
      if (child !== media) play(child, [{ opacity: 0 }, { opacity: 1 }], "hinge");
    }
  } else arrive(media, 0);

  return () => {
    const current = dialog.querySelector<HTMLElement>(`.${styles.media}`);
    const destination = current && thumbnail(current, previous);
    if (current) leave(current, destination);
    dialog.close();
    const focus = destination?.closest("button,a") ?? previous;
    if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
  };
}
