import s from "./whatsapp.module.css";

export function travel(shell: HTMLElement, entering: boolean) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const done = shell.querySelector<HTMLElement>("."+s.done)!;
  const message = shell.querySelector<HTMLElement>("."+s.composer)!;
  const hero = done.querySelector<HTMLElement>("[data-photo]");
  const picture = message.querySelector<HTMLElement>("."+s.picture);
  const animations: Animation[] = [];
  function move(node: Element, start: Keyframe, end: Keyframe) {
    animations.push(node.animate(entering ? [start, end] : [end, start], {
      duration: 280, easing: "cubic-bezier(.32,0,.18,1)", fill: "both",
    }));
  }
  const origin = shell.getBoundingClientRect();
  function box(node: HTMLElement) {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { left: left-origin.left+"px", top: top-origin.top+"px", width: width+"px", height: height+"px" };
  }
  let frame: HTMLElement | undefined;
  if (hero && picture?.querySelector("img")) {
    const start = box(hero);
    const end = box(picture);
    frame = document.createElement("div");
    frame.className = s.travelling;
    frame.inert = true;
    const detail = hero.cloneNode(true) as HTMLElement;
    const corner = picture.cloneNode(true) as HTMLElement;
    frame.append(detail, corner);
    shell.append(frame);
    move(frame, { ...start, borderRadius: "0px" }, { ...end, borderRadius: "6px" });
    move(corner, { opacity: 0 }, { opacity: 1 });
    move(hero, { opacity: 0 }, { opacity: 0 });
    move(picture, { opacity: 0 }, { opacity: 0 });
  }
  move(shell, { height: done.offsetHeight+"px" }, { height: message.offsetHeight+"px" });
  const center = { transform: "translateX(0)", visibility: "visible" };
  move(done, center, { ...center, transform: "translateX(-100%)" });
  move(message, { ...center, transform: "translateX(100%)" }, center);
  function finish() {
    frame?.remove();
    for (const animation of animations) animation.cancel();
    window.removeEventListener("resize", finish);
  }
  animations[0].onfinish = finish;
  window.addEventListener("resize", finish);
  return finish;
}
