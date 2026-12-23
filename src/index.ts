import { findComponent, findOrigin } from "./origin.js";
import { takePicture } from "./picture.js";
import { toSource } from "./sourcemap.js";
import type { Capture, Ghost, HauntOptions, Haunting } from "./types.js";
import { createView } from "./view.js";
import { watch } from "./watch.js";

export type { Ghost, HauntOptions, Haunting, Origin } from "./types.js";

const PICTURE_NODES = 200;
let nextId = 1;

function labelOf(element: Element): string {
  const id = element.id ? `#${element.id}` : "";
  const classes = [...element.classList].slice(0, 2).map(name => `.${name}`).join("");
  const text = ((element as HTMLElement).innerText ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
  const short = text.length > 32 ? `${text.slice(0, 31)}…` : text;
  return `${element.localName}${id}${classes}${short ? ` "${short}"` : ""}`;
}

function cameBack(ghost: Capture, used: Set<Element>): boolean {
  if (ghost.element.isConnected) return true;
  for (const child of ghost.parent?.children ?? []) {
    if (!ghost.siblings.has(child) && !used.has(child) && child.isEqualNode(ghost.element)) {
      used.add(child);
      return true;
    }
  }
  return false;
}

export function haunt(target: string | Element = "body", options: HauntOptions = {}): Haunting {
  if (typeof document === "undefined") {
    return { ghosts: [], show() {}, hide() {}, clear() {}, stop() {} };
  }
  const { fade = 4000, ignore, panel = true, onVanish } = options;
  const limit = Math.max(1, options.limit ?? 50);
  const ghosts: Capture[] = [];
  let pending: Capture[] = [];
  let budget = PICTURE_NODES;
  let queued = false;
  let stopped = false;

  const view = createView(ghosts, fade, panel, clear);

  function concerns(element: Element): boolean {
    if (element === view.host || element.contains(view.host)) return false;
    if (ignore && element.closest(ignore)) return false;
    if (typeof target === "string") return !!(element.closest(target) || element.querySelector(target));
    return target.contains(element) || element.contains(target);
  }

  async function settle(gone: Capture[]): Promise<void> {
    await Promise.all(gone.map(async ghost => {
      if (ghost.origin) ghost.origin = await toSource(ghost.origin);
    }));
    if (stopped) return;
    view.render();
    if (onVanish) for (const ghost of gone) onVanish(ghost);
  }

  function flush(): void {
    queued = false;
    const batch = pending;
    pending = [];
    budget = PICTURE_NODES;
    if (stopped) return;
    const used = new Set<Element>();
    const gone = batch.filter(ghost => !cameBack(ghost, used));
    if (!gone.length) return;
    ghosts.push(...gone);
    for (const old of ghosts.splice(0, Math.max(0, ghosts.length - limit))) view.forget(old);
    view.add(gone.filter(ghost => ghosts.includes(ghost)));
    void settle(gone);
  }

  const unwatch = watch((victims, method, getError) => {
    const siblings = new Map<Element | null, Set<Element>>();
    for (const element of victims) {
      const earlier = pending.findIndex(ghost => ghost.element === element);
      if (earlier >= 0) pending.splice(earlier, 1);
      if (pending.length >= limit) continue;
      if (!concerns(element)) continue;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const error = getError();
      const parent = element.parentElement;
      if (!siblings.has(parent)) siblings.set(parent, new Set(parent?.children));
      const around = parent?.getBoundingClientRect();
      const own = parent !== document.scrollingElement;
      const nodes = element.getElementsByTagName("*").length + 1;
      const affordable = nodes <= budget;
      if (affordable) budget -= nodes;
      pending.push({
        id: nextId++,
        label: labelOf(element),
        element,
        parent,
        time: Date.now(),
        method,
        origin: findOrigin(error.stack ?? ""),
        component: findComponent(element),
        error,
        box: { x: rect.left + scrollX, y: rect.top + scrollY, width: rect.width, height: rect.height },
        offset: {
          x: rect.left - (around?.left ?? 0) + (own ? parent?.scrollLeft ?? 0 : 0),
          y: rect.top - (around?.top ?? 0) + (own ? parent?.scrollTop ?? 0 : 0)
        },
        picture: affordable ? takePicture(element, rect.width, rect.height) : null,
        siblings: siblings.get(parent)!
      });
    }
    if (pending.length && !queued) {
      queued = true;
      queueMicrotask(flush);
    }
  });

  function clear(): void {
    for (const ghost of ghosts.splice(0)) view.forget(ghost);
    view.render();
  }

  return {
    get ghosts(): readonly Ghost[] {
      return ghosts;
    },
    show() {
      view.host.style.removeProperty("display");
    },
    hide() {
      view.host.style.setProperty("display", "none", "important");
    },
    clear,
    stop() {
      if (stopped) return;
      stopped = true;
      unwatch();
      view.destroy();
      ghosts.length = 0;
    }
  };
}
