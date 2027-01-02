"use client";

import { useEffectEvent, useLayoutEffect } from "react";
import { flushSync } from "react-dom";

type Mark = { id: number; page: string; depth: number; previous?: number };
type Layer = Mark & { position: ScrollToOptions; returnScroll?: ScrollToOptions; close?: () => void };

const layers: Layer[] = [];
let sequence = 0;
let leaving = false;
let closing = false;
let returning: Promise<void> | undefined;

// The browser scrolls back to where the layer was opened; undo that before it is painted.
// history.scrollRestoration cannot do it: a link followed from a layer would leave the page on "manual".
function position(): ScrollToOptions {
  return { left: window.scrollX, top: window.scrollY, behavior: "instant" };
}

function keepScroll(point = position()) {
  requestAnimationFrame(() => window.scrollTo(point));
}

function write(layer: Mark, replace = false) {
  const state = {
    ...history.state, overlay: layer.id, overlayPage: layer.page,
    overlayDepth: layer.depth, overlayParent: layer.previous,
  };
  if (replace) history.replaceState(state, "");
  else history.pushState(state, "");
}

function navigation() {
  return (window as Window & { navigation?: {
    currentEntry: { key: string; index: number };
    entries(): { url: string }[];
  } }).navigation;
}

function readMark(state: typeof history.state): Mark | undefined {
  const page = window.location?.href;
  const depth = state?.overlayDepth;
  if (!page || state?.overlayPage !== page || !Number.isSafeInteger(state.overlay) ||
      !Number.isSafeInteger(depth) || depth < 1 || depth >= history.length) return;
  const nav = navigation();
  if (nav?.currentEntry) {
    const entries = nav.entries();
    for (let i = 1; i <= depth; i++) {
      if (entries[nav.currentEntry.index - i]?.url !== page) return;
    }
  }
  return { page, depth, id: state.overlay as number, previous: state.overlayParent as number | undefined };
}

let recovering: string | undefined;
const silent = new WeakSet<Event>();

function recover(mark: Mark, point: ScrollToOptions) {
  recovering = mark.page;
  function restoreLayers() {
    if (window.location.href !== mark.page) return;
    // A draft can reopen while go() is pending. Reuse the abandoned entry if still there.
    const stale = readMark(history.state);
    let replace = stale?.id === mark.id;
    let previous = replace ? mark.previous : stale?.id;
    let depth = replace ? mark.depth : (stale?.depth ?? 0) + 1;
    for (const layer of layers) {
      if (layer.page !== mark.page) continue;
      layer.previous = previous;
      layer.depth = depth++;
      write(layer, replace);
      replace = false;
      previous = layer.id;
    }
  }

  returning = new Promise<void>(done => {
    const timeout = setTimeout(finish, 1000);
    function finish(event?: Event) {
      clearTimeout(timeout);
      window.removeEventListener("popstate", finish);
      window.removeEventListener("pagehide", finish);
      recovering = undefined;
      returning = undefined;
      done();
      if (event?.type === "pagehide") {
        window.addEventListener("pageshow", restoreLayers, { once: true });
        return;
      }
      if (event?.type === "popstate") {
        silent.add(event);
        if (window.location.href === mark.page) keepScroll(point);
      }
      restoreLayers();
    }
    window.addEventListener("popstate", finish);
    window.addEventListener("pagehide", finish);
    try {
      history.go(-mark.depth);
    } catch {
      finish();
    }
  });
}

export function watchLayerHistory() {
  let timer: ReturnType<typeof setTimeout>;
  function cancelInspection() {
    clearTimeout(timer);
  }
  function inspect(event?: PopStateEvent) {
    clearTimeout(timer);
    if (recovering || event && silent.has(event)) return;
    const mark = readMark(event ? event.state : history.state);
    if (!mark) return;
    const key = navigation()?.currentEntry?.key;
    timer = setTimeout(() => {
      if (window.location.href !== mark.page || key !== navigation()?.currentEntry?.key) return;
      if (layers.some(layer => layer.page === mark.page)) return;
      if (history.state?.overlay !== mark.id && (!key || history.state?.overlay != null)) return;
      if (history.state?.overlay == null) write(mark, true);
      const point = position();
      recover(mark, point);
    });
  }
  inspect();
  window.addEventListener("pagehide", cancelInspection);
  window.addEventListener("popstate", inspect);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("pagehide", cancelInspection);
    window.removeEventListener("popstate", inspect);
  };
}

function back(event: PopStateEvent) {
  if (recovering || silent.has(event)) return;
  const layer = layers.at(-1);
  const close = layer?.close;
  if (!layer || !close || layer.page !== window.location?.href || (event.state ?? history.state)?.overlay !== layer.previous) return;
  const before = position();
  closing = true;
  try {
    flushSync(close);
  } finally {
    closing = false;
  }
  if (layer.close) {
    keepScroll(layer.position);
    // A step opened meanwhile has restored this entry below its own.
    if (layers.at(-1) === layer) write(layer);
    return;
  }
  keepScroll(layer.returnScroll ?? before);
  // Closing may have opened the next layer already.
  layers.splice(layers.indexOf(layer), 1);
  if (!layers.length) window.removeEventListener("popstate", back);
}

export function trackBack(close: () => void, returnScroll?: ScrollToOptions) {
  // After a reload history keeps the old numbers: new ones have to be above them.
  sequence = Math.max(sequence, history.state?.overlay ?? 0);
  const page = window.location?.href;
  const top = layers.at(-1)?.page === page ? layers.at(-1) : undefined;
  const pending = recovering !== undefined && recovering === page;
  const restored = !top && !pending ? readMark(history.state) : undefined;
  const reuse = top && !top.close && history.state?.overlay === top.id;
  if (!pending && top?.close && history.state?.overlay !== top.id) {
    // Back is already on the entry before this layer; a refresh only erased the mark.
    write(top, !closing);
  }
  const parent = pending ? top : readMark(history.state);
  const layer: Layer = reuse ? top : {
    ...restored ?? {
      id: ++sequence, page, depth: (parent?.depth ?? 0) + 1,
      previous: pending ? top?.id : history.state?.overlay,
    },
    position: position(),
  };
  layer.close = close;
  layer.returnScroll = returnScroll;
  if (!reuse) {
    if (!restored && !pending) write(layer);
    layers.push(layer);
    window.addEventListener("popstate", back);
  }

  function rememberScroll() {
    if (history.state?.overlay === layer.id) layer.position = position();
  }
  window.addEventListener("scroll", rememberScroll);
  return () => {
    window.removeEventListener("scroll", rememberScroll);
    layer.close = undefined;
    queueMicrotask(() => {
      const current = layers.at(-1)?.id;
      let count = 0;
      let target: ScrollToOptions | undefined;
      while (layers.length && !layers.at(-1)?.close) {
        target = layers.pop()?.returnScroll ?? target;
        count++;
      }
      if (!layers.length) window.removeEventListener("popstate", back);
      if (leaving) {
        leaving = false;
        return;
      }
      if (recovering || page !== window.location?.href || history.state?.overlay !== current) return;
      if (!count) return;
      returning = new Promise(done => window.addEventListener("popstate", () => {
        returning = undefined;
        keepScroll(target);
        done();
      }, { once: true }));
      if (count === 1) history.back();
      else history.go(-count);
    });
  };
}

// A refresh under way while history moves back makes Next load the whole page again.
export async function afterBack(run: () => void) {
  await new Promise(done => setTimeout(done));
  await returning;
  run();
}

export function closeForLink(close: () => void) {
  leaving = true;
  close();
}

export function useOverlayBack(onClose: () => void, active = true, returnScroll?: ScrollToOptions) {
  const dismiss = useEffectEvent(onClose);
  useLayoutEffect(() => {
    if (active) return trackBack(() => dismiss(), returnScroll);
  }, [active, returnScroll]);
}

// Back shows pages as they were before the person joined this group.
export function refreshAfterLeaving(path: string, refresh: () => void) {
  window.addEventListener("popstate", function left() {
    if (location.pathname === path) return;
    window.removeEventListener("popstate", left);
    setTimeout(refresh);
  });
}
