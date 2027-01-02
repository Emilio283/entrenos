"use client";

import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { Loading } from "@/components/ui/loading";
import s from "./gallery.module.css";

export const GalleryRouteContext = createContext(false);
const radius = 13;

type Tile = { top: number; bottom: number; left: number; right: number; pending: boolean };

export function loadingRow(tiles: Tile[], center: number, height: number) {
  let best: number | undefined;
  for (const tile of tiles) {
    if (!tile.pending) continue;
    const y = (tile.top + tile.bottom) / 2;
    if (y < radius || y > height - radius || tile.bottom - tile.top < radius * 2) continue;
    if (tiles.some(other => !other.pending && other.top === tile.top &&
      other.left < center + radius && other.right > center - radius)) continue;
    if (best === undefined || Math.abs(y - height / 2) < Math.abs(best - height / 2)) best = y;
  }
  return best;
}

export function GalleryRoute({ active, children }: { active: boolean; children: ReactNode }) {
  return <GalleryRouteContext value={active}>{children}{active && <Progress route />}</GalleryRouteContext>;
}

function isPending(cover: Element) {
  const image = cover.querySelector<HTMLImageElement>("img[data-loading=true]");
  return !!image && !image.complete;
}

export function openingProgress() {
  let first: Element | null | undefined;
  return (covers: Element[]) => {
    if (first === undefined) first = covers[0];
    if (first !== covers[0]) first = null;
    if (first === null) return;
    return covers.length > 0 && covers.every(isPending);
  };
}

function Progress({ route = false }: { route?: boolean }) {
  const sign = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const marker = sign.current!;
    const area = marker.parentElement!;
    const opening = route ? openingProgress() : undefined;
    function place() {
      const grid = route ? Array.from(area.querySelectorAll("[data-gallery-area] [data-grid]"))
        .find(node => node.getClientRects().length) : area.matches("[data-grid]") ? area : area.querySelector("[data-grid]");
      if (!grid || grid.matches('[data-grid="measuring"]')) {
        marker.hidden = !grid && !area.querySelector("[data-gallery-wait]");
        marker.style.top = "50dvh";
        marker.style.left = "50%";
        return;
      }
      const covers = Array.from(grid.querySelectorAll("[data-gallery-post]:not([inert] *)"));
      const visible = opening?.(covers);
      if (visible !== undefined) {
        marker.hidden = !visible;
        return;
      }
      if (!covers.some(isPending)) {
        marker.hidden = true;
        return;
      }
      const rect = grid.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const tiles = covers.map(cover => {
        const { top, bottom, left, right } = cover.getBoundingClientRect();
        const label = cover.closest("button")?.parentElement?.querySelector("[data-caption]");
        return { top, bottom: label?.getBoundingClientRect().top ?? bottom, left, right, pending: isPending(cover) };
      });
      const y = loadingRow(tiles, center, innerHeight);
      marker.hidden = y === undefined;
      if (y !== undefined) {
        const origin = area.getBoundingClientRect();
        marker.style.top = y - origin.top + "px";
        marker.style.left = center - origin.left + "px";
      }
    }
    place();
    const observer = new MutationObserver(place);
    observer.observe(area, { subtree: true, childList: true, attributeFilter: ["data-loading", "src", "inert", "data-grid"] });
    area.addEventListener("load", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      area.removeEventListener("load", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [route]);
  return <div data-gallery-progress="" className={s.progress} ref={sign}><Loading overlay size={26} /></div>;
}

export function GalleryArea({ children }: { children: ReactNode }) {
  const route = useContext(GalleryRouteContext);
  return <GalleryRouteContext value={true}><div data-gallery-area="" className={s.area}>{children}{!route && <Progress />}</div></GalleryRouteContext>;
}

export function GridProgress() {
  return useContext(GalleryRouteContext) ? null : <Progress />;
}
