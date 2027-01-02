"use client";

import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { Loading } from "@/components/ui/loading";
import s from "./gallery.module.css";

const Shared = createContext(false);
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

function Progress() {
  const sign = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const marker = sign.current!;
    const area = marker.parentElement!;
    function place() {
      const grid = area.matches("[data-grid]") ? area : area.querySelector("[data-grid]");
      if (!grid || grid.matches('[data-grid="measuring"]')) {
        marker.hidden = !grid && !area.querySelector("[data-gallery-wait]");
        marker.style.top = "50dvh";
        marker.style.left = "50%";
        return;
      }
      if (!grid.querySelector("img[data-loading=true]:not([inert] *)")) {
        marker.hidden = true;
        return;
      }
      const rect = grid.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const tiles = Array.from(grid.querySelectorAll("[data-gallery-post]:not([inert] *)"), cover => {
        const { top, bottom, left, right } = cover.getBoundingClientRect();
        const label = cover.closest("button")?.parentElement?.querySelector("[data-caption]");
        const image = cover.querySelector<HTMLImageElement>("img[data-loading=true]");
        const pending = !!image && !image.complete;
        return { top, bottom: label?.getBoundingClientRect().top ?? bottom, left, right, pending };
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
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, []);
  return <div className={s.progress} ref={sign}><Loading overlay size={26} /></div>;
}

export function GalleryArea({ children }: { children: ReactNode }) {
  return <Shared value={true}><div className={s.area}>{children}<Progress /></div></Shared>;
}

export function GridProgress() {
  return useContext(Shared) ? null : <Progress />;
}
